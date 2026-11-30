import { createClient } from "@/lib/supabase/server";
import { CreatePharmacyForm } from "@/components/onboarding/create-pharmacy-form";

/**
 * Create pharmacy (onboarding) — server page.
 * Prefills pharmacy name / phone from the details entered at
 * registration (stored as Supabase user metadata). The organization is
 * only created when the form is submitted, via createPharmacyAction.
 */
export default async function CreatePharmacyPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const metadata = (data.user?.user_metadata ?? {}) as Record<string, unknown>;

  return (
    <CreatePharmacyForm
      defaultValues={{
        pharmacyName:
          typeof metadata.pharmacy_name === "string" ? metadata.pharmacy_name : "",
        phone: typeof metadata.phone === "string" ? metadata.phone : "",
      }}
    />
  );
}
