import type { Metadata } from "next";
import BuyCredits from "@/components/BuyCredits";
import { CREDITS, SUBSCRIPTION } from "@/config/kit";
import { creditBalance } from "@/lib/credits";
import { readLink } from "@/lib/signed-link";
import { getServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account", robots: { index: false, follow: false } };

/**
 * A customer's private page, opened from a signed link in their email
 * (signLink("account", id)): no password to forget. Shows the balance and
 * lets them buy credits or the subscription.
 */
export default async function AccountPage({ searchParams }: { searchParams: { t?: string; paid?: string } }) {
  const accountId = readLink("account", searchParams.t);
  if (!accountId) return <p style={{ padding: 24 }}>This link has expired. Ask for a new one by email.</p>;
  const supabase = getServiceClient();
  const { data: account } = await supabase.from("accounts").select("id, name, is_pro").eq("id", accountId).maybeSingle();
  if (!account) return <p style={{ padding: 24 }}>Account not found.</p>;
  const balance = await creditBalance(supabase, account.id);
  return (
    <section style={{ maxWidth: 640, margin: "32px auto", padding: "0 16px" }}>
      <h1>Hello {account.name}</h1>
      {searchParams.paid && <p>Thank you. Your payment went through; credits appear within a minute.</p>}
      <p>
        You have <strong>{balance}</strong> credits{account.is_pro ? ` and ${SUBSCRIPTION.name}` : ""}.
      </p>
      <BuyCredits
        token={searchParams.t as string}
        packs={CREDITS.packs.map((p) => ({ id: p.id, label: `${p.credits} credits for ${p.price} ${CREDITS.currency.toUpperCase()}` }))}
        subscription={
          SUBSCRIPTION.monthlyPrice > 0
            ? { label: `${SUBSCRIPTION.name}: ${SUBSCRIPTION.monthlyPrice} ${CREDITS.currency.toUpperCase()} a month`, active: account.is_pro }
            : null
        }
      />
    </section>
  );
}
