# SmartBooth with Memento Analytics

SmartBooth reads completed POS sessions from its MySQL database and uses the analytics engine and dashboard in `MementoAnalytics`. Sign in as an admin and open **Analytics** after completing a session. Reopening or refreshing the dashboard reads the latest committed sales.

## Start in VS Code

With Docker running, use **Tasks: Run Task** from the VS Code Command Palette and choose **Run SmartBooth with Analytics**. From a terminal in this directory, the same task is `sh dev.sh`.

Open [SmartBooth](http://127.0.0.1:5180/). On a fresh local database, use `admin` and the `SMARTBOOTH_ADMIN_PASSWORD` value from `MementoAnalytics/smartbooth/.env`, which the task creates on first run. Existing databases retain their accounts. Set `SMARTBOOTH_WEB_PORT` in that file to use a different local port. Run `docker compose stop` here to stop the services.

## Session reporting

The Admin API sends committed session snapshots to the private Python service. Reports use the package and add-on prices recorded at checkout, and revenue uses what was collected after change. Manila is the default POS timezone. If pointing the Java backend at an existing database, configure `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `SMARTBOOTH_ANALYTICS_URL`, and `SMARTBOOTH_POS_TIME_ZONE` as appropriate for that deployment.

The SmartBooth POS model has no cash drawer counts or wallet statements, so those reconciliations display as unavailable. Alert details are read-only in the SmartBooth dashboard.
