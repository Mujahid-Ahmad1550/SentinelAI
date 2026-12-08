import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Factory, ArrowRight } from 'lucide-react'
import { Card, CardHeader } from '../common/ui'
import IsoMap from '../maps/IsoMap'
import ZoneModal from '../maps/ZoneModal'
import CameraModal from '../monitoring/CameraModal'
import IncidentModal from '../alerts/IncidentModal'
import { useApp } from '../../context/AppContext'

export default function CampusOverview() {
  const { mode, envZones, envCameras } = useApp()
  const [zone, setZone] = useState(null), [cam, setCam] = useState(null), [inc, setInc] = useState(null)
  const campus = mode === 'campus'
  return (
    <Card className="p-5 h-full">
      <CardHeader icon={campus ? Building2 : Factory} title={campus ? 'Campus Overview' : 'Industry Overview'}
        action={<Link to={campus ? '/campus-security' : '/industry-security'} className="text-sm font-semibold text-brand flex items-center gap-1">View Map <ArrowRight className="h-4 w-4" /></Link>} />
      <IsoMap env={mode} zones={envZones} cameras={envCameras} selectedId={zone?.id} onSelectZone={setZone} onSelectCamera={setCam} />
      <div className="flex items-center justify-between mt-1"><p className="text-xs text-muted">Select a building or camera marker for details.</p></div>
      {zone && <ZoneModal zone={zone} onClose={() => setZone(null)} onOpenIncident={(i) => { setZone(null); setInc(i) }} />}
      {cam && <CameraModal camera={cam} onClose={() => setCam(null)} />}
      {inc && <IncidentModal incident={inc} onClose={() => setInc(null)} />}
    </Card>
  )
}
