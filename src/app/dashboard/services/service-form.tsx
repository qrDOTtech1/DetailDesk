"use client";
import { useActionState, useState } from "react";
import { upsertService, deleteService } from "../actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui";

type Service = {
  id: string; name: string; description: string | null; category: string;
  price_cents: number; duration_minutes: number; deposit_required: boolean;
  deposit_type: string; deposit_value: number; is_active: boolean;
  rebook_after_days: number | null; image_url?: string | null;
};

export function ServiceForm({ service, onDone }: { service?: Service; onDone?: () => void }) {
  const [state, formAction, pending] = useActionState(
    async (prev: unknown, fd: FormData) => {
      const r = await upsertService(prev as null, fd);
      if (r?.success) onDone?.();
      return r;
    }, null);
  
  return (
    <form action={formAction} className="space-y-3">
      {service && <input type="hidden" name="id" value={service.id} />}
      <div className="space-y-1.5">
        <Label>Nom</Label>
        <Input name="name" required defaultValue={service?.name} placeholder="Carte NFC avis Google" />
      </div>
      <div className="space-y-1.5">
        <Label>Description</Label>
        <Textarea name="description" defaultValue={service?.description ?? ""} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Catégorie</Label>
          <Select name="category" defaultValue={["interior","exterior","polish","ceramic","restoration"].includes(service?.category ?? "") ? "other" : (service?.category ?? "nfc")}>
            <option value="nfc">Cartes NFC</option>
            <option value="keychain">Porte-clés</option>
            <option value="bookmark">Marque-pages</option>
            <option value="token_clip">Clips jetons</option>
            <option value="custom">Pièce sur mesure</option>
            <option value="other">Autre</option>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Délai de fabrication (jours)</Label>
          <Input name="lead_days" type="number" min={1} max={120} required
            defaultValue={service ? Math.max(1, Math.round(service.duration_minutes / 1440)) : 3} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Image (URL, optionnel)</Label>
        <Input name="image_url" type="url" defaultValue={service?.image_url ?? ""} placeholder="https://…/photo.jpg" />
      </div>
      <div className="space-y-1.5">
        <Label>Prix unitaire (€)</Label>
        <Input name="price_euros" type="number" min={0} step="0.01" required
          defaultValue={service ? service.price_cents / 100 : ""} placeholder="89" />
      </div>
      <input type="hidden" name="deposit_type" value="fixed" />
      <input type="hidden" name="deposit_value" value="0" />
      <div className="space-y-1.5">
        <Label>Relance de réachat automatique</Label>
        <Select name="rebook_after_days" defaultValue={String(service?.rebook_after_days ?? 0)}>
          <option value="0">Désactivée</option>
          <option value="30">30 jours après la commande</option>
          <option value="60">60 jours après</option>
          <option value="90">90 jours après</option>
          <option value="180">6 mois après</option>
        </Select>
        <p className="text-xs text-muted-foreground">
          Le client reçoit un email « envie d'en recommander ? » avec le lien de ta boutique.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <input id={`act-${service?.id ?? "new"}`} type="checkbox" name="is_active" defaultChecked={service?.is_active ?? true} />
        <Label htmlFor={`act-${service?.id ?? "new"}`}>Actif (visible dans la boutique)</Label>
      </div>
      {(state as { error?: string } | null)?.error && (
        <p className="text-sm text-destructive">{(state as { error?: string }).error}</p>
      )}
      {(state as { success?: string } | null)?.success && (
        <p className="text-sm text-emerald-600">{(state as { success?: string }).success}</p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "…" : service ? "Enregistrer" : "Ajouter le produit"}
      </Button>
    </form>
  );
}

export function ServiceRowActions({ service }: { service: Service }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="w-full sm:w-auto">
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => setEditing((v) => !v)}>
          {editing ? "Fermer" : "Modifier"}
        </Button>
        <form action={deleteService}>
          <input type="hidden" name="id" value={service.id} />
          <Button variant="ghost" size="sm" type="submit">Désactiver</Button>
        </form>
      </div>
      {editing && (
        <div className="mt-4 w-full rounded-md border p-4 sm:w-[360px]">
          <ServiceForm service={service} onDone={() => setEditing(false)} />
        </div>
      )}
    </div>
  );
}
