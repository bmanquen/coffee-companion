import { storeSubscriptionsUrl } from '@coffee-companion/api/lib/plan'
import { createFileRoute } from '@tanstack/react-router'
import { H1 } from '@/components/typography/h1'
import { marketingHead } from '@/lib/marketing-head'

const TITLE = 'Support — Coffee Companion'
const DESCRIPTION =
  'How to reach Coffee Companion support, delete your account, and manage or cancel Pro.'
const SUPPORT_EMAIL = 'support@coffeecompanion.app'

export const Route = createFileRoute('/_marketing/support')({
  head: () =>
    marketingHead({ title: TITLE, description: DESCRIPTION, path: '/support' }),
  component: SupportPage,
})

export function SupportPage() {
  return (
    <div className="flex flex-col gap-10 py-12">
      <header className="flex max-w-2xl flex-col gap-4">
        <H1>Support</H1>
        <p className="text-muted-foreground">
          Something not working, or a question about your account? Email{' '}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-medium text-foreground underline"
          >
            {SUPPORT_EMAIL}
          </a>
          . Tell us whether you use the iPhone app, the Android app, or the
          website, and what you were doing when it went wrong.
        </p>
      </header>

      <Section id="delete-account" title="Delete your account">
        <p className="text-muted-foreground">
          In the app, open the Account tab and press Delete account. On the
          website, open Account and press Delete account. We keep your account
          for 30 days: sign in again before then and you can restore it. After
          30 days it is deleted for good.
        </p>
        <p className="text-muted-foreground">
          Deleting your account doesn't cancel a subscription you bought through
          the App Store or Google Play. Cancel it with Apple or Google, as
          below, so you aren't charged again.
        </p>
      </Section>

      <Section id="manage-pro" title="Manage or cancel Pro">
        <p className="text-muted-foreground">
          If you bought Pro in the iPhone or iPad app, Apple bills it. Change or
          cancel it in{' '}
          <a
            href={storeSubscriptionsUrl.appStore}
            target="_blank"
            rel="noreferrer noopener"
            className="underline hover:text-foreground"
          >
            your Apple subscriptions
          </a>
          . If you bought it in the Android app, Google Play bills it. Change or
          cancel it in{' '}
          <a
            href={storeSubscriptionsUrl.playStore}
            target="_blank"
            rel="noreferrer noopener"
            className="underline hover:text-foreground"
          >
            your Google Play subscriptions
          </a>
          . On a new device, press Restore purchases on the app's Account tab.
        </p>
        <p className="text-muted-foreground">
          If you bought Pro on the website, open Account and press Manage
          subscription.
        </p>
      </Section>
    </div>
  )
}

function Section({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={id} className="flex max-w-2xl flex-col gap-3">
      <h2 id={id} className="text-2xl font-bold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  )
}
