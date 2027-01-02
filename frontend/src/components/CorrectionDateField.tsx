import { useFiscalYear } from '@/contexts/FiscalYearContext'
import type { FiscalYear } from '@/types'

interface CorrectionDateFieldProps {
  id: string
  value: string
  onChange: (date: string) => void
  /** The fiscal year of the verification that is corrected */
  fiscalYearId: number
  /** What is corrected, with a capital letter: "Fakturan" */
  what: string
}

/** The date of a correction. Says so when it ends up in another fiscal year than what it corrects. */
export default function CorrectionDateField({ id, value, onChange, fiscalYearId, what }: CorrectionDateFieldProps) {
  const { fiscalYears } = useFiscalYear()
  const booked = fiscalYears.find((year) => year.id === fiscalYearId)
  const covers = (year: FiscalYear) => year.start_date <= value && value <= year.end_date
  const target = fiscalYears.find(covers)
  const today = new Date().toISOString().slice(0, 10)

  return (
    <div>
      <label className="label" htmlFor={id}>Rättelsens datum</label>
      <input id={id} type="date" value={value} onChange={(e) => onChange(e.target.value)} className="input w-full" />
      {booked && covers(booked) && booked.end_date < today && (
        <p className="mt-1 text-xs text-gray-500">
          Räkenskapsåret {booked.label} är fortfarande öppet, så rättelsen hör hemma där. Är momsen för den perioden redan
          deklarerad väljer du dagens datum.
        </p>
      )}
      {booked && value && !covers(booked) && (
        <p className="mt-2 rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
          {booked.is_closed && `Räkenskapsåret ${booked.label} är stängt. `}
          {target
            ? `${what} är bokförd ${booked.label}, men rättelsen hamnar i ${target.label}.`
            : 'Det finns inget räkenskapsår för det datumet i Reknir.'}
        </p>
      )}
    </div>
  )
}
