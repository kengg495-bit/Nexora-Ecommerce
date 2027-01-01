#!/usr/bin/env bash
# Runs every migration and check against a plain Postgres database (no Supabase needed).
# Usage: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run_local.sh
# Lines with "expect:" in the check files are meant to fail; the script only fails
# when a check file stops early or a final "passed" line is missing.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="verity_check_$$"
psql -q -d postgres -c "create database $DB" >/dev/null
trap 'psql -q -d postgres -c "drop database if exists $DB" >/dev/null' EXIT
run() { psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }
run supabase/tests/00_supabase_stub_for_local_check.sql >/dev/null
for f in supabase/migrations/*.sql; do run "$f" >/dev/null; done
run supabase/tests/01_profit_and_rls_check.sql >/dev/null 2>&1
out=$(run supabase/tests/02_accounts_invites_check.sql 2>&1) || true
echo "$out" | grep -q "accounts checks passed" || { echo "$out"; echo "FAILED: 02_accounts_invites_check"; exit 1; }
out=$(run supabase/tests/03_imports_reports_check.sql 2>&1) || true
echo "$out" | grep -q "phase 2 checks passed" || { echo "$out"; echo "FAILED: 03_imports_reports_check"; exit 1; }
out=$(run supabase/tests/04_encode_order_check.sql 2>&1) || true
echo "$out" | grep -q "encode order checks passed" || { echo "$out"; echo "FAILED: 04_encode_order_check"; exit 1; }
out=$(run supabase/tests/05_ai_foundation_check.sql 2>&1) || true
echo "$out" | grep -q "phase 3 ai checks passed" || { echo "$out"; echo "FAILED: 05_ai_foundation_check"; exit 1; }
out=$(run supabase/tests/06_money_recovery_check.sql 2>&1) || true
echo "$out" | grep -q "money recovery checks passed" || { echo "$out"; echo "FAILED: 06_money_recovery_check"; exit 1; }
out=$(run supabase/tests/07_stock_check.sql 2>&1) || true
echo "$out" | grep -q "stock checks passed" || { echo "$out"; echo "FAILED: 07_stock_check"; exit 1; }
out=$(run supabase/tests/08_packing_photo_check.sql 2>&1) || true
echo "$out" | grep -q "packing photo checks passed" || { echo "$out"; echo "FAILED: 08_packing_photo_check"; exit 1; }
out=$(run supabase/tests/09_platform_fees_check.sql 2>&1) || true
echo "$out" | grep -q "platform fee checks passed" || { echo "$out"; echo "FAILED: 09_platform_fees_check"; exit 1; }
out=$(run supabase/tests/10_recovery_matching_check.sql 2>&1) || true
echo "$out" | grep -q "recovery matching checks passed" || { echo "$out"; echo "FAILED: 10_recovery_matching_check"; exit 1; }
out=$(run supabase/tests/11_daily_brief_check.sql 2>&1) || true
echo "$out" | grep -q "daily brief checks passed" || { echo "$out"; echo "FAILED: 11_daily_brief_check"; exit 1; }
out=$(run supabase/tests/12_audit_check.sql 2>&1) || true
echo "$out" | grep -q "audit checks passed" || { echo "$out"; echo "FAILED: 12_audit_check"; exit 1; }
out=$(run supabase/tests/13_sample_shop_check.sql 2>&1) || true
echo "$out" | grep -q "sample shop checks passed" || { echo "$out"; echo "FAILED: 13_sample_shop_check"; exit 1; }
out=$(run supabase/tests/14_delete_business_check.sql 2>&1) || true
echo "$out" | grep -q "delete business checks passed" || { echo "$out"; echo "FAILED: 14_delete_business_check"; exit 1; }
out=$(run supabase/tests/15_team_chat_check.sql 2>&1) || true
echo "$out" | grep -q "team chat checks passed" || { echo "$out"; echo "FAILED: 15_team_chat_check"; exit 1; }
out=$(run supabase/tests/16_chat_actions_check.sql 2>&1) || true
echo "$out" | grep -q "chat actions checks passed" || { echo "$out"; echo "FAILED: 16_chat_actions_check"; exit 1; }
out=$(run supabase/tests/17_meta_inbox_check.sql 2>&1) || true
echo "$out" | grep -q "meta inbox checks passed" || { echo "$out"; echo "FAILED: 17_meta_inbox_check"; exit 1; }
out=$(run supabase/tests/18_shipping_details_check.sql 2>&1) || true
echo "$out" | grep -q "shipping details checks passed" || { echo "$out"; echo "FAILED: 18_shipping_details_check"; exit 1; }
out=$(run supabase/tests/19_verity_bot_check.sql 2>&1) || true
echo "$out" | grep -q "verity bot checks passed" || { echo "$out"; echo "FAILED: 19_verity_bot_check"; exit 1; }
out=$(run supabase/tests/20_bot_auto_reply_check.sql 2>&1) || true
echo "$out" | grep -q "bot auto reply checks passed" || { echo "$out"; echo "FAILED: 20_bot_auto_reply_check"; exit 1; }
out=$(run supabase/tests/21_bot_timer_check.sql 2>&1) || true
echo "$out" | grep -q "bot timer checks passed" || { echo "$out"; echo "FAILED: 21_bot_timer_check"; exit 1; }
out=$(run supabase/tests/22_restock_forecast_check.sql 2>&1) || true
echo "$out" | grep -q "restock forecast checks passed" || { echo "$out"; echo "FAILED: 22_restock_forecast_check"; exit 1; }
out=$(run supabase/tests/23_ads_analyst_check.sql 2>&1) || true
echo "$out" | grep -q "ads analyst checks passed" || { echo "$out"; echo "FAILED: 23_ads_analyst_check"; exit 1; }
echo "All database checks passed"
