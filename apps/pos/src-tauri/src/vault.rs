//! Coffre du jeton d'appareil (docs/06).
//!
//! - Windows (et Linux en développement) : coffre du système, via `keyring` (Gestionnaire
//!   d'identification Windows, Secret Service). Le jeton n'est jamais écrit en clair sur disque.
//! - Android : fichier dans le dossier privé de l'application, inaccessible aux autres
//!   applications (bac à sable Android). Passage au Keystore Android prévu avec les builds signés.

const ACCOUNT: &str = "device-token";

#[cfg(not(mobile))]
mod store {
    use super::ACCOUNT;

    const SERVICE: &str = "cx-caisse";

    fn entry() -> Result<keyring::Entry, String> {
        keyring::Entry::new(SERVICE, ACCOUNT).map_err(|error| error.to_string())
    }

    pub fn read(_app: &tauri::AppHandle) -> Result<Option<String>, String> {
        match entry()?.get_password() {
            Ok(token) => Ok(Some(token)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(error) => Err(error.to_string()),
        }
    }

    pub fn write(_app: &tauri::AppHandle, token: &str) -> Result<(), String> {
        entry()?
            .set_password(token)
            .map_err(|error| error.to_string())
    }

    pub fn clear(_app: &tauri::AppHandle) -> Result<(), String> {
        match entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(error) => Err(error.to_string()),
        }
    }
}

#[cfg(mobile)]
mod store {
    use super::ACCOUNT;
    use std::{fs, io::ErrorKind, path::PathBuf};
    use tauri::Manager;

    fn path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
        let dir = app
            .path()
            .app_data_dir()
            .map_err(|error| error.to_string())?;
        fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
        Ok(dir.join(ACCOUNT))
    }

    pub fn read(app: &tauri::AppHandle) -> Result<Option<String>, String> {
        match fs::read_to_string(path(app)?) {
            Ok(token) => Ok(Some(token)),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error.to_string()),
        }
    }

    pub fn write(app: &tauri::AppHandle, token: &str) -> Result<(), String> {
        fs::write(path(app)?, token).map_err(|error| error.to_string())
    }

    pub fn clear(app: &tauri::AppHandle) -> Result<(), String> {
        match fs::remove_file(path(app)?) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
            Err(error) => Err(error.to_string()),
        }
    }
}

/// Forme attendue : `cxd.<restaurantId>.<deviceId>.<secret>` ; le reste est refusé.
fn looks_like_token(token: &str) -> bool {
    token.starts_with("cxd.") && token.len() < 256 && token.split('.').count() == 4
}

#[tauri::command]
pub fn vault_read(app: tauri::AppHandle) -> Result<Option<String>, String> {
    store::read(&app)
}

#[tauri::command]
pub fn vault_write(app: tauri::AppHandle, token: String) -> Result<(), String> {
    if !looks_like_token(&token) {
        return Err("jeton d'appareil mal formé".into());
    }
    store::write(&app, &token)
}

#[tauri::command]
pub fn vault_clear(app: tauri::AppHandle) -> Result<(), String> {
    store::clear(&app)
}

#[cfg(test)]
mod tests {
    use super::looks_like_token;

    #[test]
    fn refuse_ce_qui_n_est_pas_un_jeton() {
        assert!(looks_like_token("cxd.a.b.c"));
        assert!(!looks_like_token("autre.a.b.c"));
        assert!(!looks_like_token("cxd.a.b"));
    }
}
