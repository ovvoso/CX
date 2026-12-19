//! Partie native de la caisse CX (ADR 0002). Elle reste volontairement petite : l'application
//! est l'interface React ; ici, seulement ce que le navigateur ne sait pas faire en sécurité.
//! Pour l'instant : le coffre du jeton d'appareil (docs/06). L'impression arrive à l'étape 6.

mod vault;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            vault::vault_read,
            vault::vault_write,
            vault::vault_clear
        ])
        .run(tauri::generate_context!())
        .expect("impossible de démarrer la caisse");
}
