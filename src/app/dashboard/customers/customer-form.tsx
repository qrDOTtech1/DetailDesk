"use client";
import { useActionState } from "react";
import { upsertCustomer } from "../actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui";

type Customer = { id: string; full_name: string; email: string | null; phone: string | null; notes: string | null };

export function CustomerForm({ customer }: { customer?: Customer }) {
  const [state, formAction, pending] = useActionState(upsertCustomer, null);
  return (
    <form action={formAction} className="space-y-3">
      {customer && <input type="hidden" name="id" value={customer.id} />}
      <div className="space-y-1.5"><Label>Nom complet</Label>
        <Input name="full_name" required defaultValue={customer?.full_name} /></div>
      <div className="space-y-1.5"><Label>Email</Label>
        <Input name="email" type="email" defaultValue={customer?.email ?? ""} /></div>
      <div className="space-y-1.5"><Label>Téléphone</Label>
        <Input name="phone" defaultValue={customer?.phone ?? ""} /></div>
      <div className="space-y-1.5"><Label>Notes</Label>
        <Textarea name="notes" defaultValue={customer?.notes ?? ""} /></div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "…" : customer ? "Enregistrer" : "Ajouter le client"}
      </Button>
    </form>
  );
}
