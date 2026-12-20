//! Partie native de la caisse CX (ADR 0002). Elle reste volontairement petite : l'application
//! est l'interface React ; ici, seulement ce que le navigateur ne sait pas faire en sécurité.
//! Ici : le coffre du jeton d'appareil (docs/06), la base locale SQLite (module SQL de Tauri,
//! docs/07), l'envoi des tickets aux imprimantes (docs/08) et, sur ordinateur, les mises à jour
//! signées (docs/06).

mod printer;
mod vault;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .setup(|app| {
            #[cfg(desktop)]
            updates(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            vault::vault_read,
            vault::vault_write,
            vault::vault_clear,
            printer::printer_send_network,
            printer::printer_list_windows,
            printer::printer_send_windows
        ])
        .run(tauri::generate_context!())
        .expect("impossible de démarrer la caisse");
}

/// Mises à jour : actives seulement dans une version publiée, dont la configuration porte la clé
/// publique de signature (ajoutée par le workflow « Versions de la caisse »). Une version de
/// développement ou de CI n'a pas cette clé : elle ne cherche aucune mise à jour.
#[cfg(desktop)]
fn updates(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    if app.config().plugins.0.contains_key("updater") {
        app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
        app.handle().plugin(tauri_plugin_process::init())?;
    }
    Ok(())
}
