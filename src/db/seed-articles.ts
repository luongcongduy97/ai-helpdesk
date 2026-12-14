/**
 * Fake help-centre articles for a made-up product ("the app"). All names,
 * prices and policies are invented for the demo.
 */
export type SeedArticle = { title: string; body: string };

export const SEED_ARTICLES: SeedArticle[] = [
  {
    title: "Refunds for duplicate or unexpected charges",
    body: `If you were charged twice for the same plan in one billing period, we refund the duplicate charge automatically once you tell us. Reply to your ticket with the date of both charges; you do not need to send card details.

Refunds go back to the original payment method within 5 business days. Your bank may need a few extra days to show the money on your statement.

Charges you do not recognise are usually an annual renewal. Check Settings → Billing → Invoices to see every charge with its plan and date. If a charge is still unknown, tell us and we will look into it.`,
  },
  {
    title: "Changing or cancelling your plan",
    body: `You can switch between the Free, Team and Business plans at any time from Settings → Billing → Plan.

When you upgrade, the new plan starts at once and you pay only the difference for the rest of the billing period. When you downgrade, the change takes effect at the end of the current period, so you keep your features until then.

To cancel, choose "Cancel plan" on the same page. Your workspace moves to the Free plan at the end of the period. We do not delete your data when you cancel.`,
  },
  {
    title: "Downloading invoices and receipts",
    body: `Every payment creates an invoice. Open Settings → Billing → Invoices and choose Download to get a PDF.

To add a company name, address or tax number to future invoices, edit the billing details on the same page. Invoices that were already issued cannot be changed, but we can reissue an invoice from the last 90 days: reply to your ticket with the invoice number.`,
  },
  {
    title: "Updating your payment method",
    body: `Workspace owners can change the card used for billing in Settings → Billing → Payment method. The new card is used for the next charge.

If a payment fails, we try again after 3 days and after 7 days and send a notice in the app. Your workspace keeps working during this time. After the third failed attempt the workspace moves to the Free plan until a working payment method is added.`,
  },
  {
    title: "Resetting your password",
    body: `On the sign-in page choose "Forgot password" and enter the email address of your account. Open the link in the message within 30 minutes and choose a new password of at least 8 characters.

If the link has expired, request a new one; only the newest link works. If you signed up with a single sign-on provider, reset the password with that provider instead.

Support agents can never see or set your password.`,
  },
  {
    title: "Cannot sign in to your account",
    body: `First check that you are using the email address you signed up with and that Caps Lock is off. After 5 wrong passwords in a row the account is locked for 15 minutes to protect it; wait and try again, or reset your password.

If your workspace uses single sign-on, choose "Sign in with SSO" instead of entering a password.

If you still cannot sign in, tell us the time you tried and the message you saw. Do not send your password.`,
  },
  {
    title: "Changing the email address on your account",
    body: `Open Profile → Email, enter the new address and confirm it with the link we send there. Until you confirm, you keep signing in with the old address.

If you no longer have access to the old address, a workspace owner can change it for you from Settings → Members. For security reasons support cannot change the email address of an account without the owner's approval.`,
  },
  {
    title: "Inviting teammates to a workspace",
    body: `Owners and admins can invite people from Settings → Members → Invite. Enter one or more email addresses and choose a role: Member or Admin.

Invitations are valid for 7 days. If someone did not receive theirs, ask them to check the spam folder, then use "Resend" next to their name. The Free plan allows up to 3 members; Team and Business plans have no member limit.

To remove someone, choose "Remove" next to their name. Their work stays in the workspace.`,
  },
  {
    title: "Turning on two-step verification",
    body: `Two-step verification asks for a code from an authenticator app each time you sign in on a new device. Turn it on in Profile → Security → Two-step verification and scan the QR code with your authenticator app.

Save the backup codes in a safe place. Each backup code works once. If you lose your phone and your backup codes, a workspace owner can turn off two-step verification for your account.`,
  },
  {
    title: "Exporting your data to CSV",
    body: `Open the project you want to export and choose More → Export → CSV. The file includes every task with its title, status, assignee, due date and labels.

Large projects are exported in the background; we show a notice when the file is ready and keep it for 24 hours.

If the Export button does nothing, check that your browser allows downloads from the app and that pop-ups are not blocked. Exports are limited to 50,000 rows per file.`,
  },
  {
    title: "Changes do not sync between devices",
    body: `The app saves changes as you type and syncs them to your other devices within a few seconds. A small cloud icon at the top of the page shows the sync status.

If changes do not appear on another device:
1. Check that both devices are online.
2. Reload the page or restart the mobile app.
3. Make sure both devices are signed in to the same workspace.

Changes made offline are kept on the device and sync when it is back online. If two people edit the same field offline, the latest change wins and the earlier one is kept in the item's history.`,
  },
  {
    title: "Supported browsers and devices",
    body: `The web app supports the two latest versions of Chrome, Edge, Firefox and Safari. Older browsers may load but some features, such as drag and drop, can fail.

Mobile apps are available for recent versions of iOS and Android.

If a page looks broken, clear the browser cache, turn off extensions that change web pages, and try again. When you report a problem, tell us the browser and version you use.`,
  },
  {
    title: "Requesting a new feature",
    body: `We read every feature request. Send it through a ticket and describe the problem you want to solve, not only the solution; this helps us find the best design.

We group similar requests and review them every month when we plan new work. We cannot promise dates for requested features, but we reply to the ticket when a feature you asked for is released.

Popular requests at the moment include dark mode, calendar sync and recurring tasks.`,
  },
  {
    title: "Support hours and response times",
    body: `Our support team answers tickets on working days. We aim to reply to high-priority tickets within 4 working hours and to other tickets within 1 working day.

Business plan customers get replies within 2 working hours for high-priority tickets.

Please send one ticket per problem and keep replies in the same ticket, so the whole history stays in one place.`,
  },
  {
    title: "How we handle your data",
    body: `Your workspace data is stored encrypted and is only used to provide the service. Support agents can read a ticket and the information you choose to share in it, but never your password.

Please do not put card numbers, passwords or other sensitive personal data in tickets.

When a workspace owner deletes a workspace, all its data is removed within 30 days. You can export your data before you delete a workspace.`,
  },
];
