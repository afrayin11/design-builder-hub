export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      dcc_admin_claim: {
        Row: {
          claimed_at: string
          id: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string
          id?: boolean
          user_id: string
        }
        Update: {
          claimed_at?: string
          id?: boolean
          user_id?: string
        }
        Relationships: []
      }
      dcc_import_chunks: {
        Row: {
          chunk_no: number
          import_id: string
          rows: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          chunk_no: number
          import_id: string
          rows: NonNullable<Json>
        }
        Update: {
          chunk_no?: number
          import_id?: string
          rows?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "dcc_import_chunks_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "dcc_sync_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      dcc_login_attempts: {
        Row: {
          attempts: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          attempts: number
          key: string
          window_start?: string
        }
        Update: {
          attempts?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      dcc_sources: {
        Row: {
          import_id: string | null
          path: string
          record_count: number
          slot: number
          source_name: string
          source_url: string
          synced_at: string
          synced_by: string
        }
        ComputedFields: never
        Insert: {
          import_id?: string | null
          path: string
          record_count: number
          slot: number
          source_name: string
          source_url?: string
          synced_at?: string
          synced_by?: string
        }
        Update: {
          import_id?: string | null
          path?: string
          record_count?: number
          slot?: number
          source_name?: string
          source_url?: string
          synced_at?: string
          synced_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "dcc_sources_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "dcc_sync_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      dcc_stock_inputs: {
        Row: {
          bdp: number
          code: string
          price: number
        }
        ComputedFields: never
        Insert: {
          bdp?: number
          code: string
          price?: number
        }
        Update: {
          bdp?: number
          code?: string
          price?: number
        }
        Relationships: []
      }
      dcc_sync_logs: {
        Row: {
          actor_email: string
          actor_id: string
          expected_import: string | null
          fingerprint: string | null
          finished_at: string | null
          id: string
          message: string
          record_count: number
          result: string
          slot: number
          source_name: string
          source_url: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          actor_email: string
          actor_id?: string
          expected_import?: string | null
          fingerprint?: string | null
          finished_at?: string | null
          id?: string
          message?: string
          record_count?: number
          result?: string
          slot: number
          source_name: string
          source_url?: string
          started_at?: string
        }
        Update: {
          actor_email?: string
          actor_id?: string
          expected_import?: string | null
          fingerprint?: string | null
          finished_at?: string | null
          id?: string
          message?: string
          record_count?: number
          result?: string
          slot?: number
          source_name?: string
          source_url?: string
          started_at?: string
        }
        Relationships: []
      }
      dcc_target_approvals: {
        Row: {
          actor_email: string
          actor_id: string
          approved_at: string
          id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_email: string
          actor_id?: string
          approved_at?: string
          id?: string
          version: number
        }
        Update: {
          actor_email?: string
          actor_id?: string
          approved_at?: string
          id?: string
          version?: number
        }
        Relationships: []
      }
      dcc_target_history: {
        Row: {
          actor_email: string
          actor_id: string
          changed_at: string
          id: string
          new_value: NonNullable<Json>
          previous_value: Json | null
          reason: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_email: string
          actor_id?: string
          changed_at?: string
          id?: string
          new_value: NonNullable<Json>
          previous_value?: Json | null
          reason: string
          version: number
        }
        Update: {
          actor_email?: string
          actor_id?: string
          changed_at?: string
          id?: string
          new_value?: NonNullable<Json>
          previous_value?: Json | null
          reason?: string
          version?: number
        }
        Relationships: []
      }
      dcc_targets: {
        Row: {
          adjustment: number
          approved_at: string | null
          approved_by: string | null
          id: boolean
          mode: string
          scoped: NonNullable<Json>
          source_url: string
          targets: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          adjustment?: number
          approved_at?: string | null
          approved_by?: string | null
          id?: boolean
          mode?: string
          scoped?: NonNullable<Json>
          source_url?: string
          targets: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          adjustment?: number
          approved_at?: string | null
          approved_by?: string | null
          id?: boolean
          mode?: string
          scoped?: NonNullable<Json>
          source_url?: string
          targets?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          display_name: string
          presentation_motion: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          display_name?: string
          presentation_motion?: boolean
          user_id: string
        }
        Update: {
          display_name?: string
          presentation_motion?: boolean
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_edit_dcc: { Args: Record<PropertyKey, never>; Returns: boolean }
      dcc_approve_targets: { Args: { _version: number }; Returns: undefined }
      dcc_begin_sync: {
        Args: { _expected: string; _name: string; _slot: number; _url: string }
        Returns: string
      }
      dcc_bootstrap: { Args: Record<PropertyKey, never>; Returns: undefined }
      dcc_fail_sync: {
        Args: { _id: string; _message: string }
        Returns: undefined
      }
      dcc_finish_sync: {
        Args: { _count: number; _id: string }
        Returns: string
      }
      dcc_save_stock_input: {
        Args: { _code: string; _field: string; _value: number }
        Returns: undefined
      }
      dcc_save_targets: {
        Args: {
          _expected: number
          _payload: Json
          _reason: string
          _sync?: string
        }
        Returns: number
      }
      dcc_set_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: undefined
      }
      dcc_stage_chunk: {
        Args: { _id: string; _no: number; _rows: Json }
        Returns: undefined
      }
      dcc_take_login_attempt: {
        Args: { _key: string; _limit: number; _seconds: number }
        Returns: boolean
      }
      dcc_team: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_dcc_member: { Args: Record<PropertyKey, never>; Returns: boolean }
      jsonb_object_length: { Args: { j: Json }; Returns: number }
    }
    Enums: {
      app_role: "admin" | "spv" | "asm" | "sm"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "spv", "asm", "sm"],
    },
  },
} as const
