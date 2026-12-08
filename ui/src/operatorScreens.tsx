import type { ScreenDefinition } from './screenCatalog';
import { HubOverview } from './modules/operator/UC12HubOverview';
import { UC13HubStatus } from './modules/operator/UC13HubStatus';
import { UC14Alerts } from './modules/operator/UC14Alerts';
import { DispatchCreate } from './modules/operator/UC15Dispatch';
import { IncidentCreate, IncidentDetail, IncidentList } from './modules/operator/UC16Incidents';
import { ChargingSchedule } from './modules/operator/UC17ChargingSchedule';
import { Simulation } from './modules/operator/UC18Simulation';

type Props = { screen: ScreenDefinition; onNavigate: (id: string) => void };

export function OperatorScreens({ screen, onNavigate }: Props) {
  switch (screen.id) {
    case 'OPS_UC12_HubOverview': return <HubOverview screen={screen} onNavigate={onNavigate} />;
    case 'OPS_UC13_VehicleStatus':
    case 'OPS_UC13_ParkingStatus':
    case 'OPS_UC13_ChargingStatus': return <UC13HubStatus screen={screen} onNavigate={onNavigate} />;
    case 'OPS_UC14_AlertPopup':
    case 'OPS_UC14_AlertList': return <UC14Alerts screen={screen} onNavigate={onNavigate} />;
    case 'OPS_UC15_DispatchCreate':
    case 'OPS_UC15_MinVehicleConfig': return <DispatchCreate screen={screen} onNavigate={onNavigate} />;
    case 'OPS_UC16_IncidentList': return <IncidentList screen={screen} onNavigate={onNavigate} />;
    case 'OPS_UC16_IncidentDetail': return <IncidentDetail />;
    case 'OPS_UC16_IncidentCreate': return <IncidentCreate screen={screen} onNavigate={onNavigate} />;
    case 'OPS_UC17_ChargingSchedule':
    case 'OPS_UC17_PriorityWeights': return <ChargingSchedule screen={screen} onNavigate={onNavigate} />;
    case 'OPS_UC18_SimulationSetup':
    case 'OPS_UC18_SimulationRun':
    case 'OPS_UC18_SimulationResults':
    case 'OPS_UC18_DispatchRecommendations':
    case 'OPS_UC18_ScenarioComparison': return <Simulation screen={screen} onNavigate={onNavigate} />;
    default: return null;
  }
}
