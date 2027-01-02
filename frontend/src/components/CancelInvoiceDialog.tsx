import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import CorrectionDateField from '@/components/CorrectionDateField'
import SimpleDialog from '@/components/SimpleDialog'
import { invoiceApi, supplierInvoiceApi, verificationApi } from '@/services/api'
import { InvoiceStatus, type ReversalDate } from '@/types'
import { useToast } from '@/contexts/ToastContext'
import { getErrorMessage } from '@/utils/errors'
import { formatAmountOre } from '@/utils/format'

interface CancelInvoiceDialogProps {
  kind: 'customer' | 'supplier'
  invoice: { id: number; status: InvoiceStatus; total_amount: number; invoice_verification_id?: number | null }
  /** Number and name, so that it is clear which invoice it is */
  subtitle: string
  onClose: () => void
  onCancelled: () => void | Promise<void>
}

/** Asks before an invoice is cancelled, and on which date the bookkeeping is corrected if it is booked. */
export default function CancelInvoiceDialog({ kind, invoice, subtitle, onClose, onCancelled }: CancelInvoiceDialogProps) {
  const { showToast } = useToast()
  const customer = kind === 'customer'
  const verificationId = invoice.invoice_verification_id
  const [suggestion, setSuggestion] = useState<ReversalDate | null>(null)
  const [date, setDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!verificationId) return
    let closed = false
    verificationApi
      .reversalDate(verificationId)
      .then(({ data }) => {
        if (closed) return
        setSuggestion(data)
        setDate(data.transaction_date ?? '')
      })
      .catch((err) => !closed && setError(getErrorMessage(err)))
    return () => {
      closed = true
    }
  }, [verificationId])

  // Booked, and not already corrected by hand
  const corrects = !!suggestion?.transaction_date
  const waiting = !!verificationId && !suggestion
  // With the cash method an unpaid invoice is not booked, but the customer may have it all the same
  const advice = [
    corrects && 'Fakturan är bokförd. Reknir rättar bokföringen med en ny verifikation.',
    customer &&
      invoice.status !== InvoiceStatus.DRAFT &&
      `Har kunden redan fått fakturan ska du ${corrects ? 'också ' : ''}skicka en kreditfaktura. Den gör du utanför Reknir.`,
    corrects && (customer ? 'Använd kreditfakturans datum här.' : 'Har du fått en kreditfaktura? Använd datumet på den.'),
  ].filter(Boolean)

  const submit = async () => {
    setError(null)
    if (corrects && !date) return setError('Ange rättelsens datum.')
    setSaving(true)
    try {
      const correction = corrects ? { transaction_date: date } : undefined
      await (customer ? invoiceApi.cancel(invoice.id, correction) : supplierInvoiceApi.cancel(invoice.id, correction))
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
      return
    }
    showToast(customer ? 'Fakturan har makulerats' : 'Leverantörsfakturan har makulerats', 'success')
    onClose()
    await onCancelled()
  }

  return (
    <SimpleDialog
      title={customer ? 'Makulera faktura' : 'Makulera leverantörsfaktura'}
      tone="danger"
      icon={X}
      widthClass="max-w-md"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">
            Avbryt
          </button>
          <button type="button" onClick={submit} disabled={saving || waiting} className="btn btn-danger">
            {saving ? 'Makulerar…' : 'Ja, makulera faktura'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-600">{subtitle}</p>
        <p className="text-gray-700">
          Är du säker på att du vill makulera fakturan? Den markeras som makulerad och kan inte längre användas.
        </p>

        <dl className="flex justify-between rounded-lg bg-gray-50 p-3 text-sm">
          <dt className="text-gray-600">Fakturabelopp</dt>
          <dd className="font-semibold">{formatAmountOre(invoice.total_amount)} kr</dd>
        </dl>

        {!waiting && advice.length > 0 && <p className="text-sm text-gray-700">{advice.join(' ')}</p>}
        {corrects && (
          <CorrectionDateField
            id="correction-date"
            value={date}
            onChange={(value) => {
              setDate(value)
              setError(null)
            }}
            fiscalYearId={suggestion.fiscal_year_id}
            what="Fakturan"
          />
        )}
        {error && <p role="alert" className="rounded-lg bg-red-100 p-3 text-sm text-red-700">{error}</p>}
      </div>
    </SimpleDialog>
  )
}
