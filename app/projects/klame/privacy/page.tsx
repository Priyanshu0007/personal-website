import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { getPersonalData } from "@/lib/data";

const personal = getPersonalData();

const PATH = "/projects/klame/privacy";
const DESCRIPTION =
  "What the Klame app keeps, where it keeps it, how it uses Google Drive and iCloud, and how to delete everything.";

export const metadata: Metadata = {
  title: "Klame privacy policy",
  description: DESCRIPTION,
  openGraph: {
    title: "Klame privacy policy | Priyanshu Gupta",
    description: DESCRIPTION,
    type: "website",
    images: [personal.seo.ogImage],
  },
  alternates: {
    canonical: PATH,
  },
};

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-[clamp(1.5rem,2.6vw,2.125rem)]">
        {title}
      </h2>
      <div className="prose-lite mt-6">{children}</div>
    </section>
  );
}

/**
 * The policy Google asks for before Klame may be used with any Google
 * account. It describes what the app does (github.com/Priyanshu0007/Klame):
 * when its sync, storage or permissions change, change this page and its date.
 */
export default function KlamePrivacyPage() {
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { name: "Home", path: "" },
      { name: "Projects", path: "/projects" },
      { name: "Klame", path: "/projects/klame" },
      { name: "Privacy policy", path: PATH },
    ].map(({ name, path }, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: `${personal.seo.siteUrl}${path}`,
    })),
  };

  return (
    <article id="klame-privacy" className="pb-[var(--section-padding)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <PageHeader
        size="display-md"
        back={
          <Link href="/projects/klame" className="btn btn-ghost btn-sm">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            About Klame
          </Link>
        }
        meta="In effect from 29 December 2026"
        title="Klame privacy policy"
        lede="Your papers stay on your phone. If you turn on sync, a copy goes to your own Google Drive or iCloud, and nowhere else. Klame has no server, no accounts, no ads and no analytics, and its developer never receives your papers or your Google data."
      />

      <div className="container mt-16 space-y-16 md:mt-24">
        <Section id="on-your-phone" title="What Klame keeps on your phone">
          <ul>
            <li>
              The papers you scan or add, and a small picture of each one’s
              first page.
            </li>
            <li>
              Their names, folders, sizes and page counts, and when you added
              and last opened them.
            </li>
            <li>
              Your settings, and if sync is on, which account you sync with.
            </li>
          </ul>
          <p>
            This is in the app’s own storage. Klame does not encrypt it itself
            and has no lock of its own, so it is as safe as your phone’s own
            lock. Your phone’s backup, from Google or Apple, may include it.
          </p>
        </Section>

        <Section id="camera-and-files" title="The camera and your files">
          <p>
            Klame uses the camera only while you scan or take a photo in the
            app. Pages are found and straightened on the phone. Pictures of
            pages you do not save are removed when you leave the camera, or the
            next time the app starts. Klame gets only the files that you pick.
          </p>
        </Section>

        <Section id="google-data" title="How Klame uses your Google data">
          <p>
            This applies only on Android, and only if you turn on “Sync with
            Google Drive”.
          </p>
          <p>
            <strong>What it asks for.</strong> One permission, called{" "}
            <code>drive.appdata</code>: to see, create and delete its own data
            in your Google Drive. Klame cannot see, change or delete any other
            file in your Drive.
          </p>
          <p>
            <strong>What it reads and stores:</strong>
          </p>
          <ul>
            <li>
              Your papers, each with a small file that holds its name, folder,
              type, size, page count and the date you added it. They are kept in
              a hidden folder in your Drive that only Klame can open.
            </li>
            <li>
              The email address of the Google account you choose. It is shown in
              Settings and used to sync with that same account. It is kept on
              your phone only.
            </li>
            <li>
              A temporary access key from Google. It is held in memory while
              Klame syncs, and Klame does not store it.
            </li>
          </ul>
          <p>
            <strong>What it is used for.</strong> Only to keep your papers the
            same in your Drive and on your Android phones. The data goes
            directly between your phone and Google over an encrypted connection.
          </p>
          <p>
            <strong>Who it is shared with.</strong> Nobody. Google data is not
            sold, not used for ads, not used to train AI, and not sent to the
            developer or to anyone else.
          </p>
          <p>
            Klame’s use and transfer of information received from Google APIs
            adheres to the{" "}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements.
          </p>
        </Section>

        <Section id="icloud" title="iCloud">
          <p>
            On iPhone, sync uses the iCloud account of the phone in the same
            way: your papers and their details go into a space in your own
            iCloud that only Klame can open. Klame does not learn your name or
            email address from iCloud.
          </p>
        </Section>

        <Section
          id="deleting"
          title="How long it is kept, and how to delete it"
        >
          <ul>
            <li>
              <strong>One paper or folder:</strong> delete it in Klame. With
              sync on, it is also deleted from your cloud and your other phones
              the next time each of them syncs.
            </li>
            <li>
              <strong>Everything:</strong> choose “Delete everything” in
              Settings. “Only here” clears this phone. “Everywhere” also deletes
              your papers from the cloud and your other phones.
            </li>
            <li>
              <strong>Turning sync off</strong> stops it, and leaves the copy in
              your cloud. To remove the copy too, use “Delete everything” first.
            </li>
            <li>
              <strong>Without the app:</strong> in Google Drive on the web, open
              Settings, then Manage apps, find Klame and choose to delete its
              hidden app data. On iPhone, look for Klame in the iCloud storage
              settings.
            </li>
            <li>
              <strong>Taking back access:</strong> remove Klame from the{" "}
              <a
                href="https://myaccount.google.com/connections"
                target="_blank"
                rel="noopener noreferrer"
              >
                apps connected to your Google Account
              </a>
              .
            </li>
          </ul>
          <p>
            After you delete a synced paper or folder, a tiny file stays in your
            cloud with only an ID and a time. It tells your other phones to
            delete it too, and holds no name and nothing from the paper.
            Removing the app from your phone deletes what is on the phone, but
            not the copy in your cloud.
          </p>
        </Section>

        <Section id="sharing" title="When you share a paper">
          <p>
            A paper leaves Klame for another app only when you share it. What
            that app does with it is up to that app’s own policy.
          </p>
        </Section>

        <Section id="this-website" title="This website is separate">
          <p>
            You are reading this on its developer’s own website, not in the app.
            The website uses Google Analytics for Firebase and Microsoft Clarity
            to see how its pages are used, such as which are visited and where
            people click and scroll. Both may set cookies. Neither is in the
            Klame app, and neither can see your papers or your Google Drive.
          </p>
        </Section>

        <Section id="changes" title="Changes">
          <p>
            If this policy changes, the new version and its date will be on this
            page. If Klame ever wants to use your Google data in a new way, it
            will ask you first.
          </p>
        </Section>

        <Section id="questions" title="Questions">
          <p>
            Klame is made by {personal.name}. Write to{" "}
            <a href={`mailto:${personal.email}`}>{personal.email}</a>. Your
            email address is used only to answer you.
          </p>
        </Section>
      </div>
    </article>
  );
}
