import type { ScreenDefinition } from '../../screenCatalog';
import { HubDetail } from '../shared/HubStatusScreen';

type Props = {
  screen: ScreenDefinition;
  onNavigate: (id: string) => void;
};

export function UC05HubStatus({ screen, onNavigate }: Props) {
  return <HubDetail screen={screen} onNavigate={onNavigate} />;
}
