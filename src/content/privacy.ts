// User-facing privacy policy, shown in-app (You → Privacy policy). Keep this in
// sync with /privacy-policy.md (the hostable copy you publish for the app
// stores). Written in Markdown; rendered by react-native-markdown-display.

export const PRIVACY_EFFECTIVE_DATE = "July 21, 2026";

export const PRIVACY_POLICY_MD = `# Privacy Policy

**Effective date:** ${PRIVACY_EFFECTIVE_DATE}

SimpliCare ("**SimpliCare**", "**we**", "**us**") is operated by **Akshar Media LLC**. This policy explains what we collect, how we use it, and the choices you have. We built SimpliCare to collect as little as possible — you can use the core of the app **without an account**, in which case your data stays on your device.

## The two ways you can use SimpliCare

- **Without an account (local mode).** Your medications, schedule, and adherence history are stored **only on your device**. We do not receive or store them. The AI assistant and label scanner are **not available** in this mode.
- **With an account (cloud mode).** Your data is backed up and available across devices, and you can use the AI assistant and label scanner.

## What we collect

- **Account info (cloud only):** your email, the name you choose, and a password (stored only in hashed form — we never see your plaintext password).
- **Health information you enter:** medications (name, dosage, frequency, dose times, notes) and adherence records (doses marked taken, and when).
- **Profile photo (optional):** stored on your device or, in cloud mode, on our backend.
- **AI assistant messages (cloud only):** your messages and medication list are sent to our AI provider to generate a response. Your conversation is saved **on your device** so you can see recent history and is **automatically deleted after 7 days** — it is not stored on our servers.
- **Label scan images (cloud only):** the photo is sent to our AI provider to extract the details, which pre-fill the add-medication form. We do **not** store the image on our servers.
- **Notifications:** reminders are scheduled and delivered locally by your device.

We do **not** use advertising and do **not** track you across other apps. We may keep limited technical logs to operate and protect the service.

## Who we share with

- **Appwrite** — backend, database, storage, and authentication (United States region). https://appwrite.io/privacy
- **Anthropic (Claude)** — powers the assistant and label scanner. Your inputs are **not used to train their models** and may be retained briefly for safety. https://www.anthropic.com/legal/privacy

We do not sell your personal information.

## Permissions

- **Camera** — only to scan a label you choose to scan.
- **Photos** — only to set a profile photo you choose to add.
- **Notifications** — to deliver the reminders you set.

## Keeping and deleting your data

- **Delete your account any time** in *You → Account & security → Delete account*. This permanently removes your account, medications, adherence history, and photo from our servers.
- **AI chat history** lives on your device only and auto-deletes after 7 days.
- **Local-mode data** is removed when you delete it in the app or uninstall.
- To access, correct, or get a copy of your data, email us (below).

## Security

We protect your information with encryption in transit (HTTPS/TLS) and per-user access controls, so each account can only access its own records.

## Children

SimpliCare is not directed to children under 13 (or 16 where applicable), and we do not knowingly collect their information.

## Not medical advice

SimpliCare, including its AI assistant, is for **informational purposes only and is not medical advice**. Always consult a qualified healthcare professional about your medications.

## Changes & contact

We may update this policy; material changes will update the effective date above. Questions or requests about your data:

**Akshar Media LLC** — support@simplicare.com

*This policy is governed by the laws of the Commonwealth of Pennsylvania, United States.*
`;
