import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { Session, User } from '@supabase/supabase-js';
import type { LocalUser } from '../../lib/supabase';

export interface AuthState {
  user: User | null;
  session: Session | null;
  localUser: LocalUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const initialState: AuthState = {
  user: null,
  session: null,
  localUser: null,
  isAuthenticated: false,
  isLoading: true,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuth: (
      state,
      action: PayloadAction<{
        user?: User | null;
        session?: Session | null;
        localUser?: LocalUser | null;
      }>
    ) => {
      if (action.payload.user !== undefined) {
        state.user = action.payload.user;
      }
      if (action.payload.session !== undefined) {
        state.session = action.payload.session;
      }
      if (action.payload.localUser !== undefined) {
        state.localUser = action.payload.localUser;
      }
      state.isAuthenticated = Boolean(state.session || state.user || state.localUser);
      state.isLoading = false;
    },
    clearAuth: (state) => {
      state.user = null;
      state.session = null;
      state.localUser = null;
      state.isAuthenticated = false;
      state.isLoading = false;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
  },
});

export const { setAuth, clearAuth, setLoading } = authSlice.actions;
export default authSlice.reducer;
