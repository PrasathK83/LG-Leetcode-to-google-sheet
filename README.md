# LeetCode → Google Sheets Tracker

A Chrome extension that automatically logs every accepted LeetCode submission to a Google Sheet using a free Google Apps Script web app. No Google sign-in is required inside the extension.

## Project Structure

```text
leetcode-tracker/
├── manifest.json
├── background.js
├── content.js
├── apps-script/
│   └── Code.gs
├── icons/
└── popup/
    ├── popup.html
    ├── popup.css
    └── popup.js
```

## How It Works

```text
You submit a solution on LeetCode
        ↓
Content script watches the submission check request
        ↓
If status_msg is Accepted
        ↓
Background script posts the problem data to your Apps Script web app
        ↓
Apps Script appends the row to your Google Sheet
        ↓
No Google sign-in step is needed in the extension
```

## Free Setup

### 1. Create the Google Sheet

Create a new Google Sheet and open it.

### 2. Add the Apps Script

1. In the sheet, open `Extensions -> Apps Script`.
2. Replace the default code with the contents of [apps-script/Code.gs](apps-script/Code.gs).
3. Save the script.

### 3. Deploy as a Web App

1. Click `Deploy -> New deployment`.
2. Choose `Web app`.
3. Set `Execute as` to `Me`.
4. Set `Who has access` to `Anyone`.
5. Deploy and copy the `/exec` URL.

### 4. Load the Extension

1. Open Chrome and go to `chrome://extensions/`.
2. Enable `Developer mode`.
3. Click `Load unpacked` and select this folder.

### 5. Configure the Extension

1. Open the extension popup.
2. Paste your Google Sheet link first if you want, then deploy the Apps Script web app and paste the `/exec` URL.
3. Click `Save Link`.
4. Solve an accepted problem on LeetCode.

## What Gets Logged

- Problem number
- Problem name
- Difficulty
- Status
- Date
- LeetCode problem URL

Duplicate problem names are skipped by the Apps Script.

## Apps Script Template

The web app code is in [apps-script/Code.gs](apps-script/Code.gs). It writes directly into the active sheet and can be reused for free.

## Troubleshooting

If nothing is being logged, check these first:

1. The Apps Script deployment is set to `Anyone`.
2. The popup contains the correct `/exec` URL.
3. The accepted submission request on LeetCode is still matching the check endpoint.
4. The Apps Script is bound to the target spreadsheet.

If you only saved the Google Sheet link, the extension will accept it, but it cannot write until the Apps Script web app is deployed and its `/exec` URL is saved too.
