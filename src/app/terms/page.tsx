import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Terms of Service – Principals Connect AI" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="18 December 2026">
      <p>
        These terms apply to your use of Principals Connect AI, a Nilaa AI and Go4Guru platform. By creating an account
        you agree to them.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give accurate information about yourself and the school or business you represent.</li>
        <li>Keep your password private. You are responsible for activity on your account.</li>
        <li>Only enter School ERP records that your school has the right to store and process.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>Post false or misleading vacancies, listings, prices or claims.</li>
        <li>Send spam or unsolicited bulk messages to members.</li>
        <li>Harass, impersonate or discriminate against anyone.</li>
        <li>Upload unlawful content or content you do not have the right to share.</li>
        <li>Attempt to access other members&apos; data or disrupt the service.</li>
      </ul>
      <p>We may remove content or suspend accounts that break these rules.</p>

      <h2>Listings and transactions</h2>
      <p>
        Jobs, vendor products, tours, programmes and events are offered by the schools, vendors and organisers who list
        them. Agreements you make with them, including employment, purchases and bookings, are between you and them.
        Check details such as prices, dates and eligibility directly with the provider before committing.
      </p>

      <h2>AI features</h2>
      <p>
        The AI Assistant and AI Teacher generate answers automatically. They can make mistakes. Review AI output before
        relying on it for decisions about hiring, purchasing, students or exams.
      </p>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you post. You allow us to store and display it on the platform so the service works.
      </p>

      <h2>Availability and liability</h2>
      <p>
        We work to keep the service available and secure but provide it as is, without guarantees of uninterrupted
        operation. To the extent the law allows, we are not liable for indirect losses arising from use of the platform
        or from arrangements made between members.
      </p>

      <h2>Ending your account</h2>
      <p>You can stop using the service at any time and ask us to delete your account.</p>

      <h2>Changes</h2>
      <p>We may update these terms. We will show the new date at the top and, for significant changes, tell members.</p>
    </LegalPage>
  );
}
