# Privacy policy

Required disclosures under Articles 13 and 14 of the General Data Protection Regulation (GDPR)

## 1. Data Controller

Prof. Dr.-Ing. habil. Klaus Quibeldey-Cirkel  
Juri-Gagarin-Ring 152  
99084 Erfurt  
Germany

Email: [mail@arsnova.eu](mailto:mail@arsnova.eu)

## 2. Scope of This Policy

This privacy policy applies to [{{INSTANCE_ORIGIN}}]({{INSTANCE_ORIGIN}}) (our informational and marketing website) and—where indicated—your use of the {{INSTANCE_HOST}} app for live quizzes and voting. If your organization or institution hosts the application itself, it acts as the data controller and its privacy policy applies.

## 3. Data We Collect When You Visit

When you visit {{INSTANCE_HOST}}, the server and hosting provider automatically process standard access logs (e.g., your IP address, date and time of the request, pages visited, amount of data transferred, and your browser type). The legal basis for this is Art. 6(1)(f) GDPR (our legitimate interest in operating a secure and stable platform). The retention period is determined by our hosting provider; typically, logs are deleted or anonymized shortly after your visit.

We do **not use cookies** (including third-party cookies) or analytics tools like Google Analytics. We rely on your device's **system fonts** for text rendering, and **Material Icons** are hosted directly on our servers (**no** connections are made to Google servers). Unless explicitly labeled otherwise, we do not embed third-party content (such as maps or videos). Links to third-party services are outlined in Section 4.

**Progressive Web App (PWA):** If you install {{INSTANCE_HOST}} on your device or use its offline features, your browser may cache specific content locally. This can reduce loading times and make cached content available offline. **No cookies** are set for advertising or tracking purposes.

## 4. Links to External Services

You will find links to external services on {{INSTANCE_HOST}} (e.g., GitHub). Clicking these links takes you to the respective provider's website, where their own privacy policies and terms of service apply. We have no control over their data processing activities.

## 5. Hosting and Infrastructure

{{INSTANCE_HOST}} is hosted by Hetzner Online GmbH in Germany.

The website and app at [{{INSTANCE_ORIGIN}}]({{INSTANCE_ORIGIN}}) run on Hetzner servers. If the software is hosted **by you or a third party** (e.g., your institution), access logs (like IP addresses) may be processed on their respective servers. If the application is hosted outside the EU (e.g., in the US), data transfers may occur, subject to appropriate safeguards (such as Standard Contractual Clauses under Art. 46 GDPR). A **separate** project landing page (for demos and marketing) may occasionally be hosted via GitHub Pages under a different domain—not the main {{INSTANCE_HOST}} site; for details, please see the [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-privacy-statement). The specific provider and storage location depend on the respective setup.

## 6. Your Privacy Rights

You have the following rights regarding your personal data:

- **Right to access** (Art. 15 GDPR) your processed personal data.
- **Right to rectification** (Art. 16 GDPR) of inaccurate data.
- **Right to erasure** (Art. 17 GDPR) or **restriction of processing** (Art. 18 GDPR).
- **Right to object** (Art. 21 GDPR) to processing based on our legitimate interests (Art. 6(1)(f) GDPR).
- **Right to data portability** (Art. 20 GDPR), where applicable.
- **Right to withdraw consent** (Art. 7(3) GDPR) with future effect.
- **Right to file a complaint** with a supervisory data protection authority (Art. 77 GDPR).

For inquiries or to exercise your rights, please contact: [mail@arsnova.eu](mailto:mail@arsnova.eu).

## 7. Are You Required to Provide Data?

If you are just browsing the site without creating an account, you aren't legally or contractually required to provide any personal information. You can view the site without actively providing personal details. If you contact us by email, we need your email address to reply.

### Contact form

When you use the contact form, we use your email address and message to handle and respond to your inquiry. For general inquiries, the legal basis is Article 6(1)(f) GDPR. Our legitimate interest is handling your inquiry. The app forwards the message to our monitored mailbox with our email provider. We retain inquiries there for as long as needed to handle them or meet legal obligations. To prevent abuse and duplicate submissions, the server stores an overall counter and, for up to ten minutes, a random request ID with its delivery status. We do not store the email address or message for that purpose.

## 8. Using the {{INSTANCE_HOST}} App

When you use {{INSTANCE_HOST}} for live quizzes, Q&A, or Pulse Checks, the platform is designed with privacy in mind:

- **Local-First Architecture:** As a host, your quiz content (questions and answers) is stored locally in your browser (via IndexedDB and Yjs). We do not permanently store quiz content on our servers. When you start a live session, the data is only temporarily transmitted to the server for the duration of the session.
- **Browser Storage:** Local Storage and IndexedDB may be used to hold your quiz data, settings, recently used session codes, and—in the case of feedback polls—a local identifier to prevent duplicate voting. **No cookies** are used for tracking or analytics.
- **Live Sessions Hosted by Us:** During a session hosted via the controller listed in Section 1, we process the session code, pseudonymous nicknames (or auto-generated participant IDs in anonymous mode), votes, and scores. The legal basis for this is Art. 6(1)(f) GDPR (legitimate interest in operating a real-time application). Personal data is retained only for its specified purposes.
- **Session Lifecycle:** Sessions end 24 hours after creation by default. Within the operator-defined limit and the technical hard cap of 180 days, the host may choose an earlier or later absolute deadline. We store the creation time, the global session end, a separate Q&A close time where applicable, and the time of the first successful join. The first-join marker contains no nickname and remains until the session record is deleted so that the deadline cannot later be silently reconfigured. Reaching the deadline ends access and changes but does not itself physically delete the data; the cleanup rule below applies to deletion.
- **Follow-up and Data Deletion:** After the session ends, authorized hosts may read and export existing Q&A content for 14 days; participants receive no subsequent access. The main session record and its associated content are then deleted from the systems. A narrowly limited statutory or purpose-bound **Legal Hold** may delay deletion but never extends host or participant access. Bonus records and session ratings are retained separately for no more than 90 days, and minimized administrative audit records for no more than 365 days; direct session and participant references are removed from them when the main session record is deleted. Aggregated statistics (e.g., total participant counts) contain no personally identifiable information.
- **Participation Profile and Anonymous Mode:** Before the first participant joins, the host selects preset pseudonyms, participant-chosen nicknames, or anonymous mode for the entire session. The selection is then locked. In anonymous mode, contributions have no visible byline; technical session, security, and abuse-prevention data may still be processed, so this does not constitute complete anonymization.
- **Product feedback (separate from session ratings and Pulse Check):** After you use a session, we may invite you to rate {{INSTANCE_HOST}} for ease of use or usefulness. You can add a short explanation. You can also send written feedback through “Help improve {{INSTANCE_HOST}}”. Participation is voluntary and requires neither a login nor an email address. We store your feedback when you submit it. Post-session feedback may also include an approximate participant-count range. In-app feedback may include only coarse context: language, app version, page category without URL parameters, session phase, active channel, device class, browser family and major version, operating-system family, online state, and an existing error/request ID. We do **not** transmit full URLs, session codes/IDs, nicknames, quiz, question, answer, or Q&A content, bonus codes, Local Storage content, clipboard content, or screenshots. IP addresses may be processed in short-lived server logs and rate-limiting mechanisms, but are not stored with the feedback. Reports are visible only to platform admins, not to hosts or in the presenter view; free text is never published automatically. Structured data is retained for at most about 13 months and free text for at most 90 days. Your browser may locally store information about intervals between submissions and feedback waiting to be sent; unsent drafts remain there for at most 7 days, and no cross-device profile is created. A public resolution link is shown only after admin approval. Authorized admins can generate a Markdown analysis file with a predefined prompt; comments are included only if explicitly selected. Authorized admins can permanently delete stored reports early, either all reports or those submitted up to a chosen date.

### Text analysis and quiz import

Depending on which features are enabled, the installation processes questions from the Q&A forum and free-text answers. It can group word forms and similar contributions, classify questions for moderation, or compile an overview from existing contributions.

Operators can also enable a private service to label questions in the Q&A forum and draft group names, summaries, or learning objectives. When a feature uses this service, the service receives the contribution or quiz text and associated analysis data needed for that task.

When you import a quiz, arsnova.eu validates the JSON you paste and adds the quiz to your library. If you copy a template or your own content into an external chat, its provider processes the data you enter there under its own privacy policy.

If the app is self-hosted, the data controller may be different (e.g., your institution). In that case, their respective privacy policy applies.

## 9. Changes to This Policy

We will update this privacy policy whenever the legal framework or our data processing practices change. You can always find the most current version right here on {{INSTANCE_HOST}}.
