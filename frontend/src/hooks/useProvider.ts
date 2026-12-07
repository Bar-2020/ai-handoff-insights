import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';

export function useProvider() {
  return useQuery({ queryKey: ['provider'], queryFn: api.provider });
}

export function useSetProvider() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.setProvider,
    onSuccess: (settings) => client.setQueryData(['provider'], settings),
  });
}
