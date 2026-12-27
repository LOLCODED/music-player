#!/bin/sh
data=/var/lib/cascade
image=/usr/share/nginx/html

serve_image() {
  [ "$(readlink $data/current)" = "$image" ] || { rm -f "$data/current"; ln -s "$image" "$data/current"; }
}

as_nginx() { su -s /bin/sh nginx -c "$1"; }

if [ -z "$SUBSONIC_URL" ]; then
  serve_image
elif chown -R nginx:nginx "$data" && as_nginx "node /opt/updater/server.mjs --start-only"; then
  (while :; do as_nginx "node /opt/updater/server.mjs"; sleep 2; done) &
else
  echo "updater: could not start, serving the version in this image"
  serve_image
fi
