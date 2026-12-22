// vidino-bot.exe's Windows resources: application manifest (asInvoker) and VERSIONINFO. See
// packaging/winres.rs.
include!("../packaging/winres.rs");

fn main() {
    winres::embed(winres::Exe { file: "vidino-bot.exe", description: "VI-DINO test bots", icon: None, gui: false });
}
