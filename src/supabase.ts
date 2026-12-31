import {avisar} from './dialogos';
import {createClient} from '@supabase/supabase-js';
export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
export async function run<R extends {data:unknown; error:{message:string}|null}>(q: PromiseLike<R>): Promise<NonNullable<R['data']> | any> {
  const {data,error} = await q;
  if (error) { avisar(error.message); throw error; }
  return data;
}
