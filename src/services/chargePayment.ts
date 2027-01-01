import { alertController, toastController } from '@ionic/vue'
import { fmt, periodeLabel, type Row } from './entities'
import { payCharge, paymentDate } from './charges'
import { canCreate } from './permissions'

export async function chargeToast(message: string, undo?: () => Promise<void>) {
  const toast = await toastController.create({
    message,
    duration: 4000,
    position: 'bottom',
    buttons: undo ? [{ text: 'Annuler', role: 'cancel', handler: () => void undo() }] : [],
  })
  await toast.present()
}

/** « Payer » : montant et date proposés, modifiables (une facture varie d'un mois à l'autre). Crée la dépense, annulable. */
export async function askPayment(row: Row, month: string) {
  const alert = await alertController.create({
    header: `Payer « ${row.designation} »`,
    message: `Enregistré dans vos dépenses ${row.destination === 'generale' && canCreate('depenses') ? 'générales' : 'personnelles'}.`,
    inputs: [
      { name: 'montant', type: 'number', min: 0, value: row.montant, attributes: { inputmode: 'decimal', 'aria-label': 'Montant' } },
      { name: 'date', type: 'date', value: paymentDate(row, month), attributes: { 'aria-label': 'Date du paiement' } },
    ],
    buttons: [{ text: 'Annuler', role: 'cancel' }, { text: 'Payer', role: 'confirm' }],
  })
  await alert.present()
  const { role, data } = await alert.onDidDismiss()
  if (role !== 'confirm') return
  const montant = Number(data?.values?.montant)
  const date = String(data?.values?.date ?? '')
  if (!(montant > 0)) return chargeToast('Indiquez un montant.')
  if (!date.startsWith(month)) return chargeToast(`Choisissez une date en ${periodeLabel(`${month}-01`).replace(/^\d+\s/, '')}.`)
  try {
    const undo = await payCharge(row, montant, date)
    await chargeToast(`« ${row.designation} » payée (${fmt(montant)})`, undo)
  } catch (e: any) {
    await chargeToast(e?.message ?? 'Paiement impossible.')
  }
}
