import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Select } from '@/components/form';

const options = [{ label: 'Semua kelas', value: '' }, { label: 'Kelas 3-A', value: '3-A' }];

test('the open menu floats over the content below instead of pushing it down', async () => {
  await render(<Select label="Kelas" value="" options={options} onChange={() => {}} />);
  await fireEvent.press(screen.getByLabelText('Kelas: Semua kelas'));
  const menu = StyleSheet.flatten(screen.getByTestId('select-menu').props.style);
  expect(menu.position).toBe('absolute');
  expect(menu.zIndex).toBeGreaterThan(0);
});

test('picking an option reports it and closes the menu', async () => {
  const onChange = jest.fn();
  await render(<Select label="Kelas" value="" options={options} onChange={onChange} />);
  await fireEvent.press(screen.getByLabelText('Kelas: Semua kelas'));
  await fireEvent.press(screen.getByText('Kelas 3-A'));
  expect(onChange).toHaveBeenCalledWith('3-A');
  expect(screen.queryByTestId('select-menu')).toBeNull();
});
