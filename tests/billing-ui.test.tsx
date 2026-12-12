import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

import BillSheet from "@/components/BillSheet";
import { LanguageProvider } from "@/components/LanguageProvider";
import ItemsSheet from "@/components/ItemsSheet";
import QuickActions from "@/components/QuickActions";
import type { BillDraft } from "@/hooks/useBilling";
import { billTotals } from "@/lib/billing";
import { createSeedLedger, SEED_ITEMS } from "@/lib/seed";
import type { Bill } from "@/lib/types";

/** The two billing sheets and the chips that open them, in English. */

const customers = createSeedLedger().customers;

const cashBill: Bill = {
  id: "b-7",
  number: 7,
  customerId: "c-meena",
  customerName: "Meena Devi",
  lines: [{ itemId: "i-maggi", name: "Maggi Noodles 4-pack", qty: 2, rate: 56, gstRate: 18 }],
  subtotal: 112,
  gst: 20.16,
  total: 132.16,
  mode: "cash",
  createdAt: "2026-12-12T10:56:00.000Z",
  transactionId: null,
};

function ui(node: ReactNode) {
  return render(<LanguageProvider>{node}</LanguageProvider>);
}

beforeEach(() => {
  window.localStorage.clear();
  // English makes the assertions readable; the provider hydrates it on mount.
  window.localStorage.setItem("dukaan-saathi-lang-v1", "en");
});

describe("QuickActions", () => {
  it("opens the bill builder and the shelf", () => {
    const onNewBill = vi.fn();
    const onItems = vi.fn();
    ui(<QuickActions onNewBill={onNewBill} onItems={onItems} />);

    fireEvent.click(screen.getByRole("button", { name: "New Bill" }));
    fireEvent.click(screen.getByRole("button", { name: "Items & Stock" }));
    expect(onNewBill).toHaveBeenCalledTimes(1);
    expect(onItems).toHaveBeenCalledTimes(1);
  });
});

describe("BillSheet", () => {
  it("builds a GST bill, demands a customer for udhaar, then shows the receipt", async () => {
    const onCreateBill = vi.fn().mockImplementation(async (draft: BillDraft) => {
      const totals = billTotals(draft.lines);
      return {
        id: "b-new",
        number: 1,
        customerId: draft.customerId,
        customerName: draft.customerName,
        lines: draft.lines,
        ...totals,
        mode: draft.mode,
        createdAt: "2026-12-12T10:56:00.000Z",
        transactionId: draft.mode === "udhaar" ? "tx-1" : null,
      } satisfies Bill;
    });
    ui(
      <BillSheet
        open
        items={SEED_ITEMS}
        bills={[]}
        customers={customers}
        onClose={vi.fn()}
        onCreateBill={onCreateBill}
      />,
    );

    // Two taps on the shelf: Maggi (18% GST) + atta (0%), one unit each.
    fireEvent.click(screen.getByRole("button", { name: /^Maggi Noodles 4-pack/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Aashirvaad Atta 1 kg/ }));
    expect(screen.getByText("₹131.08")).toBeInTheDocument(); // 121 + 10.08 GST

    // Udhaar without a customer never reaches the API.
    fireEvent.click(screen.getByRole("button", { name: "Udhaar" }));
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    expect(await screen.findByText("Udhaar bills need a customer.")).toBeInTheDocument();
    expect(onCreateBill).not.toHaveBeenCalled();

    // Pick Meena, create, and read the receipt with its send button.
    fireEvent.change(screen.getByLabelText("Customer (for udhaar)"), {
      target: { value: "c-meena" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    expect(await screen.findByText("INV-0001")).toBeInTheDocument();
    expect(onCreateBill).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("button", { name: /Send on WhatsApp/ })).toBeInTheDocument();
    expect(screen.getByText(/Udhaar: ₹131.08 due/)).toBeInTheDocument();
  });

  it("lists past bills in history and re-opens one as a receipt", () => {
    ui(
      <BillSheet
        open
        items={SEED_ITEMS}
        bills={[cashBill]}
        customers={customers}
        onClose={vi.fn()}
        onCreateBill={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "History" }));
    expect(screen.getByText("INV-0007")).toBeInTheDocument();
    expect(screen.getByText("₹132.16")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /INV-0007/ }));
    expect(screen.getByText("Raju Kirana Store")).toBeInTheDocument();
    expect(screen.getByText("Paid: Cash")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Send on WhatsApp/ })).toBeInTheDocument();
  });
});

describe("ItemsSheet", () => {
  it("lists the shelf, blocks an empty name, then saves a new item", async () => {
    const shelf = SEED_ITEMS.map((item) => (item.id === "i-salt" ? { ...item, stock: 3 } : item));
    const onSave = vi.fn().mockResolvedValue({
      id: "i-rice",
      name: "Rice 5 kg",
      unit: "pc",
      price: 250,
      stock: 6,
      gstRate: 5,
      updatedAt: "2026-12-12T10:56:00.000Z",
    });
    ui(<ItemsSheet open items={shelf} onClose={vi.fn()} onSave={onSave} />);

    expect(screen.getByText("Aashirvaad Atta 1 kg")).toBeInTheDocument();
    expect(screen.getByText("only 3 left")).toBeInTheDocument(); // the shelf warns before it empties

    fireEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(await screen.findByText("Enter the item name.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Item name"), { target: { value: "Rice 5 kg" } });
    fireEvent.change(screen.getByLabelText("Price (₹)"), { target: { value: "250" } });
    fireEvent.change(screen.getByLabelText("Stock"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Add item" }));

    expect(await screen.findByText("Rice 5 kg saved.")).toBeInTheDocument();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Rice 5 kg", price: 250, stock: 6, gstRate: 0 }),
    );
  });
});
