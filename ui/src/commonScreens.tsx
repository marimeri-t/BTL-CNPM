import type { ScreenDefinition } from './screenCatalog';
import { AuthScreen, LogoutScreen } from './modules/common/AuthScreens';

type Props = { screen: ScreenDefinition; onNavigate: (id: string) => void };

export function CommonScreens({ screen, onNavigate }: Props) {
  switch (screen.id) {
    case 'AUTH_UC01_Register': return <AuthScreen register onNavigate={onNavigate} />;
    case 'AUTH_UC02_Login': return <AuthScreen register={false} onNavigate={onNavigate} />;
    case 'AUTH_UC03_Logout': return <LogoutScreen onNavigate={onNavigate} />;
    default: return null;
  }
}
