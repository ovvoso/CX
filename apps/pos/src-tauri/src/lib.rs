//! Partie native de la caisse CX (ADR 0002). Elle reste volontairement petite : l'application
//! est l'interface React ; ici, seulement ce que le navigateur ne sait pas faire en sécurité.
//! Ici : le coffre du jeton d'appareil (docs/06), la base locale SQLite (module SQL de Tauri,
//! docs/07) et l'envoi des tickets aux imprimantes (docs/08).

mod printer;
mod vault;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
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
