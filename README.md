# Calendar Cleanup

A Chrome extension that deduplicates shared events on Google Calendar.

When the same event appears on multiple calendars (e.g. yours and your partner's), this extension shows it once with a diagonal-striped background combining both calendar colors.

## Install (Developer Mode)

1. Open `chrome://extensions` in Chrome
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select this project folder
5. Open [Google Calendar](https://calendar.google.com) — the extension runs automatically

## How It Works

- A content script watches the Google Calendar DOM for event elements
- Events with the same title and time but different calendar colors are detected as duplicates
- One copy is hidden; the other gets a striped background showing both colors
