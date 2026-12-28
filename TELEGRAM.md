# AM08 Telegram

Mini App URL: https://am08.one/telegram

Create a dedicated bot with @BotFather and set TELEGRAM_BOT_TOKEN in /etc/candy-mvp.env on the application host. Never commit that file. Restart candy-mvp once. Set the Main Mini App URL in BotFather to the URL above for a profile launch button. The app configures the chat menu and slash commands automatically. A regular web browser goes to the H5 home page.

One application instance runs long polling. Set TELEGRAM_POLLING=false on other instances and in tests. If a webhook already exists, polling leaves it untouched and exits. No inbound webhook or new public port is required. Keep the server clock synchronized for the five-minute signed launch window.

Private bot chat supports /start, /help, /roles, /search followed by a name, /history for the last eight messages of the selected role, and /me. Confirm age and choose a role, then send text. Use the menu button for the Mini App, including calls where the Telegram client allows microphone access. The bot shows only standard published characters. Telegram users have a dedicated identity shared between both surfaces. Existing email accounts and balances are not merged. Telegram messages are persisted in the same conversation database as the web app and follow the same AI moderation, memory and quota path.

Smoke test with a private Telegram account after configuration. Check /start, age confirmation, role selection, a text reply /history for the last eight messages of the selected role, and /me. Open the menu and check the same chat under My conversations. Verify group messages are ignored. If authentication fails, close and reopen the Mini App. Run node --test tests/telegram.test.mjs for offline protocol tests.
