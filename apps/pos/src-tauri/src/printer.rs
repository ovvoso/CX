//! Pilotes d'impression (docs/08). L'interface prépare les octets ESC/POS (`@cx/printing`) ;
//! ici, on les envoie seulement à l'imprimante :
//!
//! - réseau : connexion TCP (port 9100 en général), sur Windows comme sur Android ;
//! - USB sur Windows : imprimante installée dans Windows, à laquelle on passe les octets bruts
//!   (type de données `RAW`) par le spouleur, sans passer par son pilote graphique.

use std::io::Write;
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

/// Taille maximale d'un envoi : un ticket fait quelques kilo-octets.
const MAX_BYTES: usize = 512 * 1024;
const TIMEOUT: Duration = Duration::from_secs(5);

fn check_size(data: &[u8]) -> Result<(), String> {
    if data.is_empty() || data.len() > MAX_BYTES {
        return Err("Ticket vide ou trop grand".into());
    }
    Ok(())
}

/// Envoie un ticket à une imprimante réseau.
#[tauri::command]
pub async fn printer_send_network(host: String, port: u16, data: Vec<u8>) -> Result<(), String> {
    check_size(&data)?;
    let host = host.trim().to_string();
    if host.is_empty() || host.len() > 253 || port == 0 {
        return Err("Adresse de l'imprimante invalide".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let address = (host.as_str(), port)
            .to_socket_addrs()
            .map_err(|_| format!("Imprimante introuvable : {host}"))?
            .next()
            .ok_or_else(|| format!("Imprimante introuvable : {host}"))?;
        let mut stream = TcpStream::connect_timeout(&address, TIMEOUT)
            .map_err(|_| format!("Imprimante injoignable ({host}:{port}) : est-elle allumée ?"))?;
        stream
            .set_write_timeout(Some(TIMEOUT))
            .map_err(|e| e.to_string())?;
        stream
            .write_all(&data)
            .and_then(|()| stream.flush())
            .map_err(|_| "Envoi interrompu : vérifiez l'imprimante".to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Imprimantes installées dans Windows (USB, ou partagées), pour les choisir dans les réglages.
#[tauri::command]
pub fn printer_list_windows() -> Result<Vec<String>, String> {
    windows_spooler::list()
}

/// Envoie un ticket, en octets bruts, à une imprimante installée dans Windows.
#[tauri::command]
pub async fn printer_send_windows(name: String, data: Vec<u8>) -> Result<(), String> {
    check_size(&data)?;
    if name.trim().is_empty() || name.len() > 256 {
        return Err("Nom d'imprimante invalide".into());
    }
    tauri::async_runtime::spawn_blocking(move || windows_spooler::send(&name, &data))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(windows)]
mod windows_spooler {
    use windows::Win32::Graphics::Printing::{
        ClosePrinter, DOC_INFO_1W, EndDocPrinter, EndPagePrinter, EnumPrintersW, OpenPrinterW,
        PRINTER_ENUM_CONNECTIONS, PRINTER_ENUM_LOCAL, PRINTER_HANDLE, PRINTER_INFO_4W,
        StartDocPrinterW, StartPagePrinter, WritePrinter,
    };
    use windows::core::{PCWSTR, PWSTR};

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn list() -> Result<Vec<String>, String> {
        let flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
        let mut needed = 0u32;
        let mut count = 0u32;
        // Premier appel : taille nécessaire (échoue volontairement faute de place).
        let _ = unsafe { EnumPrintersW(flags, PCWSTR::null(), 4, None, &mut needed, &mut count) };
        if needed == 0 {
            return Ok(Vec::new());
        }
        // Tampon aligné pour les structures PRINTER_INFO_4W.
        let mut buffer = vec![0u64; (needed as usize).div_ceil(8)];
        let bytes = unsafe {
            std::slice::from_raw_parts_mut(buffer.as_mut_ptr().cast::<u8>(), needed as usize)
        };
        unsafe {
            EnumPrintersW(
                flags,
                PCWSTR::null(),
                4,
                Some(bytes),
                &mut needed,
                &mut count,
            )
        }
        .map_err(|e| format!("Liste des imprimantes illisible : {e}"))?;
        let infos = unsafe {
            std::slice::from_raw_parts(buffer.as_ptr().cast::<PRINTER_INFO_4W>(), count as usize)
        };
        Ok(infos
            .iter()
            .filter_map(|info| unsafe { info.pPrinterName.to_string().ok() })
            .collect())
    }

    struct Printer(PRINTER_HANDLE);

    impl Drop for Printer {
        fn drop(&mut self) {
            let _ = unsafe { ClosePrinter(self.0) };
        }
    }

    pub fn send(name: &str, data: &[u8]) -> Result<(), String> {
        let name_w = wide(name);
        let mut handle = PRINTER_HANDLE::default();
        unsafe { OpenPrinterW(PCWSTR(name_w.as_ptr()), &mut handle, None) }
            .map_err(|_| format!("Imprimante « {name} » introuvable dans Windows"))?;
        let printer = Printer(handle);

        let mut doc_name = wide("Ticket CX");
        let mut datatype = wide("RAW");
        let info = DOC_INFO_1W {
            pDocName: PWSTR(doc_name.as_mut_ptr()),
            pOutputFile: PWSTR::null(),
            pDatatype: PWSTR(datatype.as_mut_ptr()),
        };
        if unsafe { StartDocPrinterW(printer.0, 1, &info) } == 0 {
            return Err(format!("L'imprimante « {name} » refuse le ticket"));
        }
        let mut written = 0u32;
        let ok = unsafe {
            StartPagePrinter(printer.0).as_bool()
                && WritePrinter(
                    printer.0,
                    data.as_ptr().cast(),
                    data.len() as u32,
                    &mut written,
                )
                .as_bool()
                && EndPagePrinter(printer.0).as_bool()
        };
        let ended = unsafe { EndDocPrinter(printer.0).as_bool() };
        if !ok || !ended || written as usize != data.len() {
            return Err(format!("Impression interrompue sur « {name} »"));
        }
        Ok(())
    }
}

#[cfg(not(windows))]
mod windows_spooler {
    pub fn list() -> Result<Vec<String>, String> {
        Ok(Vec::new())
    }

    pub fn send(_name: &str, _data: &[u8]) -> Result<(), String> {
        Err("L'impression USB passe par Windows : choisissez une imprimante réseau".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;
    use std::net::TcpListener;

    #[test]
    fn envoie_le_ticket_a_une_imprimante_reseau() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let printer = std::thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut received = Vec::new();
            socket.read_to_end(&mut received).unwrap();
            received
        });
        let ticket = vec![0x1b, 0x40, b'O', b'K', 0x0a];
        tauri::async_runtime::block_on(printer_send_network(
            "127.0.0.1".into(),
            port,
            ticket.clone(),
        ))
        .unwrap();
        assert_eq!(printer.join().unwrap(), ticket);
    }

    #[test]
    fn signale_une_imprimante_eteinte() {
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let error =
            tauri::async_runtime::block_on(printer_send_network("127.0.0.1".into(), port, vec![1]))
                .unwrap_err();
        assert!(error.contains("injoignable"), "{error}");
    }

    #[test]
    fn refuse_un_envoi_vide_ou_une_adresse_vide() {
        let empty = tauri::async_runtime::block_on(printer_send_network("x".into(), 9100, vec![]));
        assert!(empty.is_err());
        let no_host =
            tauri::async_runtime::block_on(printer_send_network(" ".into(), 9100, vec![1]));
        assert!(no_host.is_err());
    }
}
