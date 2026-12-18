import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy Policy – Principals Connect AI" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="18 December 2026">
      <p>
        Principals Connect AI is a Nilaa AI and Go4Guru platform for school leaders, schools, educators and education
        service providers. This policy explains what information we collect, why, and the choices you have.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li><strong>Account details</strong> you give us when you register: name, email, phone, country, city, account type, designation, school or company, board, school type, experience, student strength, website, bio and interests.</li>
        <li><strong>Content you create</strong>: posts, messages, job vacancies and applications, vendor listings, quotation requests, enquiries, partnership posts, events, registrations and enrolments.</li>
        <li><strong>School ERP records</strong> you enter, such as student, fee, attendance, staff and transport details. These are visible only to your account.</li>
        <li><strong>AI conversations</strong> with the AI Assistant and AI Teacher.</li>
        <li><strong>Technical data</strong> needed to keep you signed in and protect the service, such as session cookies, IP address, approximate location and device type.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run your account and the features you use, and to show your profile to other members of the network.</li>
        <li>To match your requests with members, schools, vendors and programmes when you use the AI Assistant.</li>
        <li>To pass your enquiries, applications and quotation requests to the school, vendor or team you contacted.</li>
        <li>To secure the platform, prevent abuse and send account emails such as password resets.</li>
      </ul>

      <h2>Who processes your data</h2>
      <ul>
        <li><strong>Supabase</strong> stores the platform database.</li>
        <li><strong>Vercel</strong> hosts the website.</li>
        <li><strong>Google (Gemini API)</strong> processes the messages you send to the AI Assistant and AI Teacher, together with the platform data needed to answer them.</li>
        <li><strong>Better Auth</strong> provides sign-in, account security and account emails.</li>
      </ul>
      <p>We do not sell your personal information and we do not show advertising.</p>

      <h2>What other members can see</h2>
      <p>
        Your name, account type, designation, organisation, location, board, experience and bio are visible to signed-in
        members. Your email is shared only with the schools, vendors or members you apply to or send a request to, and your contact details with the platform team when you send a tour or study-abroad enquiry.
        School ERP records are never shown to other members.
      </p>

      <h2>Cookies</h2>
      <p>We use only the cookies needed to keep you signed in and secure. We do not use advertising cookies.</p>

      <h2>Your choices</h2>
      <ul>
        <li>You can edit your profile at any time from Profile &amp; settings.</li>
        <li>You can delete your own posts and School ERP records.</li>
        <li>You can ask us to export or delete your account and data using the contact details below.</li>
      </ul>

      <h2>Retention and security</h2>
      <p>
        We keep your data while your account is active and delete it when you ask us to, unless we must keep it to meet
        a legal obligation. Data is transferred over encrypted connections and access is limited to what is needed to run
        the service.
      </p>

      <h2>Children</h2>
      <p>
        Accounts are for adults acting for schools, educators and education businesses. School ERP records about students
        are entered by the school, which is responsible for having the right to do so.
      </p>

      <h2>Changes</h2>
      <p>We will update this page if our practices change and show the new date at the top.</p>
    </LegalPage>
  );
}
