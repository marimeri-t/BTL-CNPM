import { useState } from 'react';
import { AppFooter, AppHeader } from './shared';
import { screens } from './screenCatalog';
import { CommonScreens } from './commonScreens';
import { OperatorScreens } from './operatorScreens';
import { StudentScreens } from './studentScreens';

export default function App() {
  const [activeId, setActiveId] = useState('STU_UC04_HubSearch');
  const active = screens.find((screen) => screen.id === activeId) ?? screens[0];

  return (
    <div className="app-shell">
      <AppHeader active={active} onNavigate={setActiveId} />
      <div className={`app-main main-${active.role}`}>
        {active.id.startsWith('AUTH_')
          ? <CommonScreens screen={active} onNavigate={setActiveId} />
          : active.role === 'operator'
            ? <OperatorScreens screen={active} onNavigate={setActiveId} />
            : <StudentScreens screen={active} onNavigate={setActiveId} />}
      </div>
      <AppFooter />
    </div>
  );
}
