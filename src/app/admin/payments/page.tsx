import Link from "next/link";
import { and, count, eq, sql } from "drizzle-orm";
import {
  CheckCircle2,
  CircleAlert,
  CircleOff,
  CreditCard,
  FlaskConical,
  Package,
  ReceiptIndianRupee,
  ShoppingCart,
  Unlock,
  XCircle,
} from "lucide-react";
import { CopyButton } from "@/components/admin/copy-button";
import { ActionForm, InlineAction, SubmitButton } from "@/components/admin/form";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb, schema as s } from "@/db";
import type { PaymentMode } from "@/db/schema";
import { checkRazorpayConnection, removeDemoPurchases, setPaymentMode } from "@/lib/actions/admin/commerce";
import { getPaymentMode, razorpayStatus } from "@/lib/payments";
import { cn } from "@/lib/utils";

export const metadata = { title: "Payments" };

const MODES: { mode: PaymentMode; title: string; icon: typeof CreditCard; body: string }[] = [
  {
    mode: "off",
    title: "Off",
    icon: CircleOff,
    body: "Nobody can buy. Bundle pages say payments aren't available yet. You can still give access by hand.",
  },
  {
    mode: "demo",
    title: "Demo",
    icon: FlaskConical,
    body: "A built-in pretend checkout. Buying unlocks the bundle without any money. For trying the flow and showing the site.",
  },
  {
    mode: "razorpay",
    title: "Razorpay",
    icon: CreditCard,
    body: "Real Razorpay Checkout: UPI, cards, net banking. With test keys no money moves; with live keys students really pay.",
  },
];

export default async function AdminPaymentsPage() {
  const db = getDb();
  const [mode, rz, [demo], [paid]] = await Promise.all([
    getPaymentMode(),
    Promise.resolve(razorpayStatus()),
    db.select({ n: count() }).from(s.purchases).where(eq(s.purchases.method, "demo")),
    db
      .select({ n: count(), total: sql<number>`coalesce(sum(${s.purchases.amount}), 0)::int` })
      .from(s.purchases)
      .where(and(eq(s.purchases.method, "razorpay"), eq(s.purchases.status, "paid"))),
  ]);

  const live = mode === "razorpay" && rz.configured;

  return (
    <>
      <PageHeader
        title="Payments"
        description="Choose how students pay for bundles. Switch any time: it takes effect on the site straight away."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/purchases">
              <ReceiptIndianRupee /> Purchases
            </Link>
          </Button>
        }
      />

      <StatusBanner mode={mode} keyMode={rz.keyMode} configured={rz.configured} />

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Panel title="Payment mode">
            <ActionForm action={setPaymentMode} className="grid gap-3 md:grid-cols-3">
              {MODES.map((m) => {
                const current = m.mode === mode;
                const blocked = m.mode === "razorpay" && !rz.configured;
                return (
                  <div
                    key={m.mode}
                    className={cn(
                      "flex flex-col rounded-xl border p-4",
                      current && "border-primary bg-primary/5 ring-1 ring-primary",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-medium">
                        <m.icon className="size-4 text-muted-foreground" aria-hidden="true" /> {m.title}
                      </span>
                      {current && <Badge variant="success">Current</Badge>}
                    </div>
                    <p className="mt-2 flex-1 text-sm text-muted-foreground">{m.body}</p>
                    {blocked && <p className="mt-2 text-xs text-warning-soft-foreground">Needs keys first: see Razorpay setup.</p>}
                    <SubmitButton
                      name="mode"
                      value={m.mode}
                      variant={current ? "soft" : "outline"}
                      size="sm"
                      className="mt-3"
                      disabled={current || blocked}
                      pendingText="Switching…"
                    >
                      {current ? "In use" : `Use ${m.title}`}
                    </SubmitButton>
                  </div>
                );
              })}
            </ActionForm>
          </Panel>

          <Panel
            title="Razorpay setup"
            description="Keys live in the server's environment variables, never in the database."
            actions={
              rz.configured ? (
                <ActionForm action={checkRazorpayConnection}>
                  <SubmitButton variant="outline" size="sm" pendingText="Checking…">
                    Check connection
                  </SubmitButton>
                </ActionForm>
              ) : undefined
            }
          >
            <dl className="divide-y rounded-xl border">
              <StatusRow label="Key ID" detail="NEXT_PUBLIC_RAZORPAY_KEY_ID" ok={Boolean(rz.keyId)}>
                {rz.keyId ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <code className="font-mono text-xs">{rz.keyId}</code>
                    {rz.keyMode === "test" && <Badge variant="warning">Test mode</Badge>}
                    {rz.keyMode === "live" && <Badge variant="success">Live mode</Badge>}
                    {rz.keyMode === "unknown" && <Badge variant="danger">Unrecognised key</Badge>}
                  </span>
                ) : (
                  "Missing"
                )}
              </StatusRow>
              <StatusRow label="Key secret" detail="RAZORPAY_KEY_SECRET" ok={rz.hasSecret}>
                {rz.hasSecret ? "Set" : "Missing"}
              </StatusRow>
              <StatusRow label="Webhook secret" detail="RAZORPAY_WEBHOOK_SECRET" ok={rz.hasWebhookSecret} optional>
                {rz.hasWebhookSecret ? "Set" : "Missing: payments still unlock, but a closed tab can leave one pending"}
              </StatusRow>
            </dl>

            <div className="mt-4">
              <p className="text-sm font-medium">Webhook URL</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 rounded-lg bg-subtle px-3 py-2 font-mono text-xs break-all">{rz.webhookUrl}</code>
                <CopyButton value={rz.webhookUrl} />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Events: payment.captured, order.paid, payment.failed, refund.processed. Razorpay can&apos;t reach localhost, so
                webhooks only work once the site is deployed.
              </p>
            </div>
          </Panel>

          <Panel title="Going live: step by step">
            <ol className="space-y-4 text-sm">
              <Step n={1} title="Try it in Demo mode">
                Buy a bundle as a student and check the tests unlock. Nothing else is needed.
              </Step>
              <Step n={2} title="Try real Razorpay with test keys">
                Sign up free at razorpay.com (no KYC needed for test mode). In Dashboard → Account &amp; Settings → API
                Keys, generate <strong>test</strong> keys and add them to <code className="font-mono text-xs">.env.local</code>{" "}
                (or your host&apos;s environment variables), then restart. Choose Razorpay above. Pay with UPI{" "}
                <code className="font-mono text-xs">success@razorpay</code> or card 4111 1111 1111 1111, any future date, any CVV.
              </Step>
              <Step n={3} title="Add the webhook on the live site">
                Razorpay → Settings → Webhooks → Add: paste the webhook URL above, pick the four events, set a secret, and put
                the same secret in <code className="font-mono text-xs">RAZORPAY_WEBHOOK_SECRET</code>.
              </Step>
              <Step n={4} title="Switch to live keys">
                After Razorpay approves your KYC, generate <strong>live</strong> keys, replace the test keys in the host&apos;s
                environment variables and redeploy. This page will show &ldquo;Live mode&rdquo;. Remove demo purchases below.
              </Step>
            </ol>
          </Panel>
        </div>

        <aside className="min-w-0 space-y-6">
          <Panel title="How a student buys">
            <ol className="space-y-3 text-sm">
              <Flow icon={Package} text="You put paid previous papers in a bundle (Paid bundles)." />
              <Flow icon={ShoppingCart} text="A student opens a locked test, goes to the bundle page and taps Buy." />
              <Flow icon={CreditCard} text={live ? "Razorpay Checkout opens: UPI, card or net banking." : mode === "demo" ? "The demo checkout opens; Pay unlocks it free." : "With payments off, the Buy button is hidden."} />
              <Flow icon={Unlock} text="Payment is verified and every test in the bundle unlocks for them." />
            </ol>
          </Panel>

          <Panel title="Money so far">
            <p className="text-3xl font-semibold tracking-tight tabular-nums">₹{(paid.total / 100).toLocaleString("en-IN")}</p>
            <p className="text-sm text-muted-foreground">
              {paid.n} paid Razorpay {paid.n === 1 ? "purchase" : "purchases"} (test and live)
            </p>
          </Panel>

          <Panel title="Demo purchases">
            <p className="text-sm text-muted-foreground">
              {demo.n === 0
                ? "None. Bundles unlocked through the demo checkout would show here."
                : `${demo.n} ${demo.n === 1 ? "student has" : "students have"} a bundle unlocked through the demo checkout. Remove them before going live so nobody keeps free access.`}
            </p>
            {demo.n > 0 && (
              <div className="mt-3">
                <InlineAction
                  action={removeDemoPurchases}
                  fields={{}}
                  variant="outline"
                  confirm={`Remove ${demo.n} demo purchases? Those students lose access to the bundles.`}
                >
                  Remove demo purchases
                </InlineAction>
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

function StatusBanner({
  mode,
  keyMode,
  configured,
}: {
  mode: PaymentMode;
  keyMode: ReturnType<typeof razorpayStatus>["keyMode"];
  configured: boolean;
}) {
  const [tone, text] =
    mode === "off"
      ? (["neutral", "Payments are off. Students can't buy bundles."] as const)
      : mode === "demo"
        ? (["warning", "Demo mode is on. Anyone signed in can unlock a bundle without paying. Switch to Razorpay before launch."] as const)
        : !configured
          ? (["danger", "Razorpay is selected but its keys are missing, so the Buy button is hidden."] as const)
          : keyMode === "live"
            ? (["success", "Live: students pay real money through Razorpay."] as const)
            : (["warning", "Razorpay test mode: checkout is real but no money moves. Use test UPI or cards."] as const);
  const Icon = tone === "success" ? CheckCircle2 : tone === "danger" ? XCircle : CircleAlert;
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-xl px-4 py-3 text-sm",
        tone === "success" && "bg-success-soft text-success-soft-foreground",
        tone === "warning" && "bg-warning-soft text-warning-soft-foreground",
        tone === "danger" && "bg-danger-soft text-danger-soft-foreground",
        tone === "neutral" && "bg-subtle text-muted-foreground",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}

function StatusRow({
  label,
  detail,
  ok,
  optional,
  children,
}: {
  label: string;
  detail: string;
  ok: boolean;
  optional?: boolean;
  children: React.ReactNode;
}) {
  const Icon = ok ? CheckCircle2 : optional ? CircleAlert : XCircle;
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3">
      <dt className="flex w-40 shrink-0 items-start gap-2 text-sm">
        <Icon
          className={cn("mt-0.5 size-4 shrink-0", ok ? "text-success" : optional ? "text-warning-soft-foreground" : "text-danger")}
          aria-hidden="true"
        />
        <span>
          <span className="block font-medium">{label}</span>
          <span className="block font-mono text-[0.6875rem] text-muted-foreground">{detail}</span>
        </span>
      </dt>
      <dd className="min-w-0 flex-1 text-sm text-muted-foreground">{children}</dd>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold tabular-nums">
        {n}
      </span>
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        <p className="mt-0.5 text-muted-foreground">{children}</p>
      </div>
    </li>
  );
}

function Flow({ icon: Icon, text }: { icon: typeof Package; text: string }) {
  return (
    <li className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="text-muted-foreground">{text}</span>
    </li>
  );
}
