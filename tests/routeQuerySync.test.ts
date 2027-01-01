import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRouteShareUrl, getInitialRouteState } from '../src/hooks/useRouteQuerySync';

function withMockWindow(search: string, callback: () => void) {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: {
        search,
        origin: 'https://commute.example',
        pathname: '/',
        hash: '#planner',
      },
    },
  });

  try {
    callback();
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
}

test('loads valid station, time, and weather query values', () => {
  withMockWindow('?origin=Andheri&dest=CSMT&time=7%3A15%20AM&weather=heavy_rain', () => {
    assert.deepEqual(getInitialRouteState(), {
      origin: 'Andheri',
      destination: 'CSMT',
      travelTime: '7:15 AM',
      weatherMode: 'heavy_rain',
    });
  });
});

test('ignores invalid query values and keeps valid values', () => {
  withMockWindow('?origin=NotAStation&dest=Thane&time=25%3A99%20PM&weather=storm', () => {
    assert.deepEqual(getInitialRouteState(), {
      origin: 'Bhandup',
      destination: 'Thane',
      travelTime: '12:30 PM',
      weatherMode: 'normal',
    });
  });
});

test('builds a share URL from the current page with all route state', () => {
  withMockWindow('', () => {
    assert.equal(
      buildRouteShareUrl('Bhandup', 'CSMT', '12:30 PM', 'light_rain'),
      'https://commute.example/?origin=Bhandup&dest=CSMT&time=12%3A30+PM&weather=light_rain#planner'
    );
  });
});
