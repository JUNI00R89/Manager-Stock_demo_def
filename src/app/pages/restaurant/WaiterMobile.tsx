import { SharedWaiterGate } from '../../components/restaurant/SharedWaiterGate';
import { useAuth } from '../../context/AuthContext';
import { Waiter } from './Waiter';

/** `/mesero`: pantalla de mesero para celular, sin menú lateral. */
export function WaiterMobile() {
  const { user } = useAuth();
  if (user?.screen === 'waiter_shared')
    return (
      <SharedWaiterGate>
        {(waiter, lock) => <Waiter shell="mobile" waiter={waiter} onSwitchWaiter={lock} />}
      </SharedWaiterGate>
    );
  if (user?.screen === 'waiter')
    return <Waiter shell="mobile" waiter={{ id: user.id, nombre: user.name, rol: 'mesero' }} />;
  return <Waiter shell="mobile" />;
}
