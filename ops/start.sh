#!/bin/sh
set -eu
cd /srv/legit/current
case "${1:-}" in
  api) exec /usr/bin/node dist/server.js ;;
  email) exec /usr/bin/node dist/email/cli.js --watch ;;
  orders) exec /usr/bin/node dist/orders/cli.js --watch ;;
  payments) exec /usr/bin/node dist/payments/cli.js --watch ;;
  refunds) exec /usr/bin/node dist/fulfilment/cli.js --watch ;;
  payouts) exec /usr/bin/node dist/earnings/cli.js --watch ;;
  *) echo 'Unknown service instance' >&2; exit 1 ;;
esac
