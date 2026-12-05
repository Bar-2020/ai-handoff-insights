// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Card } from '../../web/src/components/Card/Card';

afterEach(cleanup);

describe('Card', () => {
  it('switches between the chart and its table view', () => {
    render(
      <Card title="Reasons" table={() => <table aria-label="reasons table" />}>
        <div>chart</div>
      </Card>,
    );
    expect(screen.getByRole('region', { name: 'Reasons' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByRole('table', { name: 'reasons table' })).toBeTruthy();
    expect(screen.queryByText('chart')).toBeNull();
  });
});
