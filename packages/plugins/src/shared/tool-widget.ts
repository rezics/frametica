import { element } from './dom';
import { icon } from './icons';
import type { IconName } from './icons';

export function toolHeading(name: string, symbol: IconName) {
  const heading = element('h3');
  heading.className = 'tool-heading';
  heading.append(icon(symbol, 17), name);
  return heading;
}

export function toolAction(text: string, symbol: IconName, label = text) {
  const action = element('button');
  action.type = 'button';
  action.setAttribute('aria-label', label);
  action.append(icon(symbol, 15), text);
  return action;
}

export function toolStatus() {
  const status = element('p');
  status.className = 'tool-status';
  status.setAttribute('role', 'status');
  return status;
}
