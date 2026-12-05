/**
 * Primary medicines (2026-12-06): the 40 medicines every retail
 * pharmacy in Bangladesh stocks first — the fast-moving essentials a
 * new shopkeeper needs in front of them on the POS screen, so they
 * can add stock in one tap instead of searching the 51,695-row
 * catalog. One row per generic + strength + form, with the most
 * common brand as the representative: tapping Add to stock opens
 * the quick-add card for that brand, and the shopkeeper fills in
 * their own real quantity, batch and prices — nothing is ever
 * pre-stocked. The values are the exact BDMedData / DGDA catalog
 * values (brand names keep their stored spacing), so the server
 * lookup can match them against medicine_catalog.
 */

import { normalizeSearchText } from "./search";

export type PrimaryMedicineKey = {
  brand_name: string;
  generic_name: string;
  strength: string;
  dosage_form: string;
};

/**
 * Whether the pharmacy already sells this primary medicine: any
 * stocked medicine with the same generic + strength + form counts,
 * whatever the brand — stocking Ace covers the Paracetamol 500
 * row, so the row leaves the list as soon as the need is met, and
 * the section disappears on its own once all 40 are covered.
 */
export function primaryCoveredByStock(
  entry: {
    generic_name: string | null;
    strength: string | null;
    dosage_form: string | null;
  },
  sellable: Array<{
    medicine: {
      generic_name: string | null;
      strength: string | null;
      dosage_form: string | null;
    };
  }>,
): boolean {
  return sellable.some(
    (item) =>
      normalizeSearchText(item.medicine.generic_name) ===
        normalizeSearchText(entry.generic_name) &&
      normalizeSearchText(item.medicine.strength) ===
        normalizeSearchText(entry.strength) &&
      normalizeSearchText(item.medicine.dosage_form) ===
        normalizeSearchText(entry.dosage_form),
  );
}

export const PRIMARY_MEDICINES: PrimaryMedicineKey[] = [
  { brand_name: "Napa", generic_name: "Paracetamol", strength: "500 mg", dosage_form: "Tablet" },
  { brand_name: "Napa", generic_name: "Paracetamol", strength: "120 mg/5 ml", dosage_form: "Syrup" },
  { brand_name: "Fimoxyl    250", generic_name: "Amoxicillin", strength: "250 mg", dosage_form: "Capsule" },
  { brand_name: "Amotid    500", generic_name: "Amoxicillin", strength: "500 mg", dosage_form: "Capsule" },
  { brand_name: "Zimax 500", generic_name: "Azithromycin", strength: "500 mg", dosage_form: "Tablet" },
  { brand_name: "Cefim-3    200", generic_name: "Cefixime", strength: "200 mg", dosage_form: "Capsule" },
  { brand_name: "Cipro A   500", generic_name: "Ciprofloxacin", strength: "500 mg", dosage_form: "Tablet" },
  { brand_name: "Flagyl    400", generic_name: "Metronidazole", strength: "400 mg", dosage_form: "Tablet" },
  { brand_name: "Seclo 20", generic_name: "Omeprazole", strength: "20 mg", dosage_form: "Capsule" },
  { brand_name: "Maxpro    20", generic_name: "Esomeprazole", strength: "20 mg", dosage_form: "Tablet" },
  { brand_name: "Pantobex    20", generic_name: "Pantoprazole", strength: "20 mg", dosage_form: "Tablet" },
  { brand_name: "Alatrol    10", generic_name: "Cetirizine Dihydrochloride", strength: "10 mg", dosage_form: "Tablet" },
  { brand_name: "Loratin", generic_name: "Loratadine", strength: "10 mg", dosage_form: "Tablet" },
  { brand_name: "Fexon 120", generic_name: "Fexofenadine Hydrochloride", strength: "120 mg", dosage_form: "Tablet" },
  { brand_name: "Orsaline-N", generic_name: "Anhydrous Glucose + Potassium Chloride + Sodium Chloride + Trisodium Citrate", strength: "6.75 gm + 750 mg + 1.3 gm + 1.45 gm", dosage_form: "Oral Saline" },
  { brand_name: "Sintel    400", generic_name: "Albendazole", strength: "400 mg", dosage_form: "Tablet" },
  { brand_name: "Motigut", generic_name: "Domperidone", strength: "10 mg", dosage_form: "Tablet" },
  { brand_name: "Emeset 8", generic_name: "Ondansetron", strength: "8 mg", dosage_form: "Tablet" },
  { brand_name: "Azmasol   HFA", generic_name: "Salbutamol", strength: "100 mcg/Metered Inhalation", dosage_form: "Aerosol Inhalation" },
  { brand_name: "Monasic 10", generic_name: "Montelukast", strength: "10 mg", dosage_form: "Tablet" },
  { brand_name: "Tolec    10", generic_name: "Ketorolac Tromethamine", strength: "10 mg", dosage_form: "Tablet" },
  { brand_name: "Jefenac", generic_name: "Diclofenac Sodium", strength: "50 mg", dosage_form: "Tablet" },
  { brand_name: "Flamex    400", generic_name: "Ibuprofen", strength: "400 mg", dosage_form: "Tablet" },
  { brand_name: "Histin", generic_name: "Chlorpheniramine Maleate", strength: "4 mg", dosage_form: "Tablet" },
  { brand_name: "Dexamethasone", generic_name: "Dexamethasone", strength: ".5 mg", dosage_form: "Tablet" },
  { brand_name: "Solone    5", generic_name: "Prednisolone", strength: "5 mg", dosage_form: "Tablet" },
  { brand_name: "Co-Clav 625", generic_name: "Amoxicillin + Clavulanic Acid", strength: "500 mg + 125 mg", dosage_form: "Tablet" },
  { brand_name: "Doxilin    100", generic_name: "Doxycycline", strength: "100 mg", dosage_form: "Capsule" },
  { brand_name: "Candid 150", generic_name: "Fluconazole", strength: "150 mg", dosage_form: "Capsule" },
  { brand_name: "Losacard    50", generic_name: "Losartan Potassium", strength: "50 mg", dosage_form: "Tablet" },
  { brand_name: "Amlowide    5", generic_name: "Amlodipine", strength: "5 mg", dosage_form: "Tablet" },
  { brand_name: "Atenolol 50", generic_name: "Atenolol", strength: "50 mg", dosage_form: "Tablet" },
  { brand_name: "Glucomet    500", generic_name: "Metformin Hydrochloride", strength: "500 mg", dosage_form: "Tablet" },
  { brand_name: "Atasin    10", generic_name: "Atorvastatin", strength: "10 mg", dosage_form: "Tablet" },
  { brand_name: "Zenc  DT  20", generic_name: "Zinc", strength: "20 mg", dosage_form: "Tablet" },
  { brand_name: "Vitamin B Complex", generic_name: "Nicotinamide + Pyridoxine Hydrochloride + Riboflavin + Vitamin B1", strength: "20 mg + 2 mg + 2 mg + 5 mg", dosage_form: "Tablet" },
  { brand_name: "Calbon D", generic_name: "Calcium + Vitamin D3", strength: "500 mg + 200 IU", dosage_form: "Tablet" },
  { brand_name: "Ferofol Z", generic_name: "Ferrous Sulphate + Folic Acid + Zinc", strength: "150 mg + 500 mcg + 22.5 mg", dosage_form: "Capsule" },
  { brand_name: "Ecosprin    75", generic_name: "Aspirin", strength: "75 mg", dosage_form: "Tablet" },
  { brand_name: "Clotrimazole", generic_name: "Clotrimazole", strength: "10 mg/gm", dosage_form: "Cream" },
];
