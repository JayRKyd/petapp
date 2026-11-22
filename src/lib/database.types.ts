// Generated from the PetApp Supabase project on 2026-11-22. Regenerate after a migration.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      appointment_pets: {
        Row: {
          appointment_id: string
          done_at: string | null
          id: string
          minutes: number
          pet_id: string
          price: number
          service_id: string
          size: string
        }
        Insert: {
          appointment_id: string
          done_at?: string | null
          id?: string
          minutes: number
          pet_id: string
          price: number
          service_id: string
          size: string
        }
        Update: {
          appointment_id?: string
          done_at?: string | null
          id?: string
          minutes?: number
          pet_id?: string
          price?: number
          service_id?: string
          size?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_pets_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_pets_pet_id_fkey"
            columns: ["pet_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          client_id: string
          code: string
          created_at: string
          date: string
          id: string
          minutes: number
          notes: string | null
          source: string
          start_minutes: number
          status: string
          updated_at: string
        }
        Insert: {
          client_id: string
          code: string
          created_at?: string
          date: string
          id?: string
          minutes: number
          notes?: string | null
          source?: string
          start_minutes: number
          status?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          code?: string
          created_at?: string
          date?: string
          id?: string
          minutes?: number
          notes?: string | null
          source?: string
          start_minutes?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          created_at: string
          id: string
          name: string
          notes: string | null
          phone: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
        }
        Relationships: []
      }
      day_overrides: {
        Row: {
          closed: boolean
          closes_minutes: number | null
          date: string
          note: string | null
          opens_minutes: number | null
        }
        Insert: {
          closed?: boolean
          closes_minutes?: number | null
          date: string
          note?: string | null
          opens_minutes?: number | null
        }
        Update: {
          closed?: boolean
          closes_minutes?: number | null
          date?: string
          note?: string | null
          opens_minutes?: number | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          appointment_id: string
          created_at: string
          id: string
          method: string | null
          paid_on: string
        }
        Insert: {
          amount: number
          appointment_id: string
          created_at?: string
          id?: string
          method?: string | null
          paid_on: string
        }
        Update: {
          amount?: number
          appointment_id?: string
          created_at?: string
          id?: string
          method?: string | null
          paid_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
        ]
      }
      pets: {
        Row: {
          breed: string | null
          client_id: string
          created_at: string
          id: string
          name: string
          notes: string | null
          photo_path: string | null
          size: string
        }
        Insert: {
          breed?: string | null
          client_id: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          photo_path?: string | null
          size: string
        }
        Update: {
          breed?: string | null
          client_id?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          photo_path?: string | null
          size?: string
        }
        Relationships: [
          {
            foreignKeyName: "pets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      next_appointment_code: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
