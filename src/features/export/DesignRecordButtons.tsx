import { useRef, useState } from 'react'
import { DesignRecordError, fromDesignRecord, toDesignRecord } from '../../engine/designRecord'
import { isEdited, useDesignStore } from '../../store/designStore'
import { useEvaluation } from '../../store/useEvaluation'
import { Button } from '../../components/ui'

/** E8 JSON design record: export, import (round-trips), and reset. Placed in the engineer context. */
export function DesignRecordButtons() {
  const ev = useEvaluation()
  const importDesign = useDesignStore((s) => s.importDesign)
  const resetDesign = useDesignStore((s) => s.resetDesign)
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const download = () => {
    const record = toDesignRecord(ev)
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `packtwin-${ev.design.id}-${ev.ambientC}C.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const onFile = async (file: File) => {
    try {
      const { design, ambientC } = fromDesignRecord(JSON.parse(await file.text()))
      const id = importDesign(design, ambientC)
      setMsg(`Imported as "${id}".`)
    } catch (e) {
      setMsg(e instanceof DesignRecordError ? e.message : 'Could not read that file.')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={download} title="Inputs, results, assumptions, model version and sources as one file">Export design record (JSON)</Button>
      <Button onClick={() => fileRef.current?.click()}>Import JSON</Button>
      {isEdited(ev.design) && <Button variant="ghost" onClick={() => resetDesign(ev.design.id)}>Reset {ev.design.name}</Button>}
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void onFile(f)
          e.target.value = ''
        }}
      />
      {msg && <span className="text-xs text-muted" role="status">{msg}</span>}
    </div>
  )
}
