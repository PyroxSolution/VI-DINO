#!/bin/bash
# Installs vidino-autoupdate on a Wings node (as root, from a checkout of this repository):
#   sudo bash examples/pterodactyl/install-autoupdate.sh
# Run it again after pulling a newer start.sh or vidino-autoupdate.sh. Logs: journalctl -u vidino-autoupdate
set -e
here=$(cd "$(dirname "$0")" && pwd)
install -D -m 755 "$here/vidino-autoupdate.sh" /usr/local/sbin/vidino-autoupdate
install -D -m 644 "$here/start.sh" /usr/local/lib/vidino-autoupdate/start.sh
install -m 644 "$here/vidino-autoupdate.service" "$here/vidino-autoupdate.timer" /etc/systemd/system/
# The updater from when the project was VI:MP: two of them would restart the same servers. Its settings come along.
if [ -f /etc/systemd/system/vimp-autoupdate.timer ]; then
    systemctl disable --now vimp-autoupdate.timer || true
    rm -f /etc/systemd/system/vimp-autoupdate.service /etc/systemd/system/vimp-autoupdate.timer /usr/local/sbin/vimp-autoupdate
    rm -rf /usr/local/lib/vimp-autoupdate
fi
if [ ! -f /etc/default/vidino-autoupdate ] && [ -f /etc/default/vimp-autoupdate ]; then
    sed 's/^\(#*\)VIMP_/\1VIDINO_/' /etc/default/vimp-autoupdate > /etc/default/vidino-autoupdate
fi
if [ ! -f /etc/default/vidino-autoupdate ]; then
    cat > /etc/default/vidino-autoupdate << 'CONF'
# vidino-autoupdate settings (see /usr/local/sbin/vidino-autoupdate). Uncomment to change.
#VIDINO_WARN_SECS=120
#VIDINO_SAY_SOON="[VI-DINO] The server updates to %s in %d seconds."
#VIDINO_SAY_NOW="[VI-DINO] The server is updating now: join again in a minute."
#VIDINO_EGG_NAME=VI-DINO
#VIDINO_PANEL_DB=panel
CONF
fi
systemctl daemon-reload
systemctl enable --now vidino-autoupdate.timer
echo "vidino-autoupdate installed: $(systemctl is-active vidino-autoupdate.timer); dry run: VIDINO_DRY_RUN=1 vidino-autoupdate"
