export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type AppRole = 'member' | 'admin'
export type ContentStatus = 'draft' | 'published' | 'archived'
export type EventRegistrationStatus = 'open' | 'closed' | 'coming_soon' | 'completed'
export type EventAttendeeStatus = 'confirmed' | 'checked_in' | 'cancelled'
export type EventPaymentStatus = 'not_required' | 'payment_pending' | 'paid' | 'failed' | 'refunded'
export type EventCertificateStatus = 'issued' | 'revoked'

export type EventCertificateRecord = {
  id: string
  registration_id: string
  event_id: string
  attendee_user_id: string | null
  participant_name: string
  participant_email: string
  event_title: string
  event_date: string
  certificate_number: string
  verification_token: string
  issued_at: string
  issued_by: string | null
  status: EventCertificateStatus
  revoked_at: string | null
  revoked_by: string | null
  revoked_reason: string | null
  reissued_at: string | null
  reissued_by: string | null
}

export type AttendeeCertificateSummary = {
  id: string
  registration_id: string
  event_id: string
  certificate_number: string
  verification_token: string
  participant_name: string
  event_name: string
  event_date: string
  issued_at: string
  status: EventCertificateStatus
  revoked_at: string | null
}

export type PublicCertificateVerification = {
  verification_status: 'VALID' | 'REVOKED' | 'INVALID'
  certificate_number: string
  participant_name: string
  event_name: string
  event_date: string
  issued_at: string
  participation_status: string
  revoked_at: string | null
}

export type AdminEventCertificateRecord = AttendeeCertificateSummary & {
  participant_email: string
  revoked_reason: string | null
  reissued_at: string | null
  ticket_code: string
  checked_in_at: string | null
}
export type ApplicationStatus =
  | 'submitted'
  | 'under_review'
  | 'accepted'
  | 'rejected'
  | 'withdrawn'
export type EnquiryStatus = 'new' | 'in_progress' | 'resolved' | 'archived'
export type CommunityMemberStatus = 'Active' | 'Onboarding' | 'Alumni'

export type CommunityTeamRecord = {
  id: string
  title: string
  description: string
  sort_order: number
  created_at: string
  updated_at: string
}

export type CommunityMemberRecord = {
  id: string
  name: string
  email: string
  department: string
  designation: string
  is_leader: boolean
  leadership_role: string | null
  status: CommunityMemberStatus
  bio: string | null
  skills: string | null
  cohort: string | null
  linkedin: string | null
  phone: string | null
  photo_url: string | null
  extra_fields: Json
  created_by: string | null
  created_at: string
  updated_at: string
}

export type PublicCommunityMemberRecord = {
  id: string
  name: string
  department: string
  designation: string
  is_leader: boolean
  leadership_role: string | null
  status: CommunityMemberStatus
  photo_url: string | null
}

export type EventRegistrationRecord = {
  id: string
  event_id: string
  attendee_name: string
  attendee_email: string
  interest: string | null
  attendee_phone: string | null
  college: string | null
  occupation?: string | null
  city: string | null
  course: string | null
  academic_year: string | null
  linkedin_url: string | null
  referral_source: string | null
  referral_code?: string | null
  ticket_code: string
  ticket_active: boolean
  ticket_issued_at: string | null
  status: EventAttendeeStatus
  payment_status: EventPaymentStatus
  payment_provider: string | null
  payment_order_id: string | null
  payment_id: string | null
  upi_transaction_ref: string | null
  payment_submitted_at: string | null
  payment_reviewed_at: string | null
  payment_reviewed_by: string | null
  amount_paise: number | null
  currency: string
  paid_at: string | null
  registered_at: string
  checked_in_at: string | null
  checked_in_by: string | null
}

export type UpiPaymentReceipt = {
  id: string
  event_id: string
  ticket_code: string
  payment_status: EventPaymentStatus
  payment_provider: string | null
  upi_transaction_ref: string | null
  amount_paise: number | null
  currency: string
  payment_submitted_at: string | null
}

export type AttendeeTicketStatus = {
  registration_id: string
  event_id: string
  event_name: string
  event_date: string
  event_venue: string
  attendee_name: string
  attendee_email: string
  ticket_code: string
  status: EventAttendeeStatus
  payment_status: EventPaymentStatus
  ticket_active: boolean
  ticket_issued_at: string | null
  amount_paise: number | null
  upi_transaction_ref: string | null
  payment_submitted_at: string | null
  payment_reviewed_at: string | null
  registered_at: string
  checked_in_at: string | null
}

type Table<Row, Insert, Update> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export interface Database {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string
          email: string
          full_name: string | null
          role: AppRole
          phone: string | null
          phone_verified_at: string | null
          created_at: string
          updated_at: string
        },
        {
          id: string
          email: string
          full_name?: string | null
          role?: AppRole
          phone?: string | null
          phone_verified_at?: string | null
          created_at?: string
          updated_at?: string
        },
        {
          email?: string
          full_name?: string | null
          role?: AppRole
          phone?: string | null
          phone_verified_at?: string | null
          updated_at?: string
        }
      >
      events: Table<
        {
          id: string
          name: string
          category: string
          short_description?: string | null
          description: string
          calendar_date: string
          date_label: string
          start_time: string
          end_time?: string | null
          format: 'In-Person' | 'Online' | 'Hybrid'
          venue: string
          location?: string | null
          content_status: ContentStatus
          registration_status: EventRegistrationStatus
          registration_opens_at?: string | null
          registration_deadline: string | null
          capacity?: number | null
          registration_url: string | null
          registration_platform: string | null
          registration_fields: Json
          entry_fee_paise: number
          poster_tag: string | null
          poster_image: string | null
          media: Json
          highlights: string[]
          speakers: string[]
          collaborators: string[]
          communities: string[]
          outcomes: string[]
          created_by: string | null
          created_at: string
          updated_at: string
        },
        {
          id?: string
          name: string
          category?: string
          short_description?: string | null
          description: string
          calendar_date: string
          date_label: string
          start_time?: string
          end_time?: string | null
          format?: 'In-Person' | 'Online' | 'Hybrid'
          venue?: string
          location?: string | null
          content_status?: ContentStatus
          registration_status?: EventRegistrationStatus
          registration_opens_at?: string | null
          registration_deadline?: string | null
          capacity?: number | null
          registration_url?: string | null
          registration_platform?: string | null
          registration_fields?: Json
          entry_fee_paise?: number
          poster_tag?: string | null
          poster_image?: string | null
          media?: Json
          highlights?: string[]
          speakers?: string[]
          collaborators?: string[]
          communities?: string[]
          outcomes?: string[]
          created_by?: string | null
          created_at?: string
          updated_at?: string
        },
        {
          name?: string
          category?: string
          short_description?: string | null
          description?: string
          calendar_date?: string
          date_label?: string
          start_time?: string
          end_time?: string | null
          format?: 'In-Person' | 'Online' | 'Hybrid'
          venue?: string
          location?: string | null
          content_status?: ContentStatus
          registration_status?: EventRegistrationStatus
          registration_opens_at?: string | null
          registration_deadline?: string | null
          capacity?: number | null
          registration_url?: string | null
          registration_platform?: string | null
          entry_fee_paise?: number
          poster_tag?: string | null
          poster_image?: string | null
          media?: Json
          highlights?: string[]
          speakers?: string[]
          collaborators?: string[]
          communities?: string[]
          outcomes?: string[]
          updated_at?: string
        }
      >
      event_certificates: Table<
        EventCertificateRecord,
        {
          id?: string
          registration_id: string
          event_id: string
          attendee_user_id?: string | null
          participant_name: string
          participant_email: string
          event_title: string
          event_date: string
          certificate_number: string
          verification_token: string
          issued_at?: string
          issued_by?: string | null
          status?: EventCertificateStatus
          revoked_at?: string | null
          revoked_by?: string | null
          revoked_reason?: string | null
          reissued_at?: string | null
          reissued_by?: string | null
        },
        {
          status?: EventCertificateStatus
          revoked_at?: string | null
          revoked_by?: string | null
          revoked_reason?: string | null
          reissued_at?: string | null
          reissued_by?: string | null
          verification_token?: string
        }
      >
      event_registrations: Table<
        EventRegistrationRecord,
        {
          id?: string
          event_id: string
          attendee_name: string
          attendee_email: string
          attendee_phone?: string | null
          occupation?: string | null
          college?: string | null
          city?: string | null
          course?: string | null
          academic_year?: string | null
          linkedin_url?: string | null
          interest?: string | null
          referral_source?: string | null
          referral_code?: string | null
          ticket_code?: string
          ticket_active?: boolean
          ticket_issued_at?: string | null
          status?: EventAttendeeStatus
          payment_status?: EventPaymentStatus
          payment_provider?: string | null
          payment_order_id?: string | null
          payment_id?: string | null
          upi_transaction_ref?: string | null
          payment_submitted_at?: string | null
          payment_reviewed_at?: string | null
          payment_reviewed_by?: string | null
          amount_paise?: number | null
          currency?: string
          paid_at?: string | null
          registered_at?: string
          checked_in_at?: string | null
          checked_in_by?: string | null
        },
        {
          attendee_name?: string
          attendee_email?: string
          attendee_phone?: string | null
          occupation?: string | null
          college?: string | null
          city?: string | null
          course?: string | null
          academic_year?: string | null
          linkedin_url?: string | null
          interest?: string | null
          referral_source?: string | null
          referral_code?: string | null
          status?: EventAttendeeStatus
          payment_status?: EventPaymentStatus
          payment_provider?: string | null
          payment_order_id?: string | null
          payment_id?: string | null
          upi_transaction_ref?: string | null
          payment_submitted_at?: string | null
          payment_reviewed_at?: string | null
          payment_reviewed_by?: string | null
          amount_paise?: number | null
          currency?: string
          paid_at?: string | null
          checked_in_at?: string | null
          checked_in_by?: string | null
        }
      >
      projects: Table<
        {
          id: string
          title: string
          description: string
          category: string
          technologies: string
          project_url: string | null
          visual_url: string | null
          featured: boolean
          status: ContentStatus
          created_by: string | null
          created_at: string
          updated_at: string
        },
        {
          id?: string
          title: string
          description: string
          category?: string
          technologies?: string
          project_url?: string | null
          visual_url?: string | null
          featured?: boolean
          status?: ContentStatus
          created_by?: string | null
          created_at?: string
          updated_at?: string
        },
        {
          title?: string
          description?: string
          category?: string
          technologies?: string
          project_url?: string | null
          visual_url?: string | null
          featured?: boolean
          status?: ContentStatus
          updated_at?: string
        }
      >
      opportunities: Table<
        {
          id: string
          title: string
          organization: string
          category: string
          description: string
          eligibility: string
          deadline: string
          application_url: string | null
          status: 'pending' | 'open' | 'closed'
          created_by: string | null
          created_at: string
          updated_at: string
        },
        {
          id?: string
          title: string
          organization?: string
          category?: string
          description: string
          eligibility?: string
          deadline?: string
          application_url?: string | null
          status?: 'pending' | 'open' | 'closed'
          created_by?: string | null
          created_at?: string
          updated_at?: string
        },
        {
          title?: string
          organization?: string
          category?: string
          description?: string
          eligibility?: string
          deadline?: string
          application_url?: string | null
          status?: 'pending' | 'open' | 'closed'
          updated_at?: string
        }
      >
      applications: Table<
        {
          id: string
          applicant_id: string
          opportunity_id: string
          status: ApplicationStatus
          answers: Json
          admin_notes: string | null
          created_at: string
          updated_at: string
        },
        {
          id?: string
          applicant_id: string
          opportunity_id: string
          status?: ApplicationStatus
          answers?: Json
          admin_notes?: string | null
          created_at?: string
          updated_at?: string
        },
        {
          status?: ApplicationStatus
          answers?: Json
          admin_notes?: string | null
          updated_at?: string
        }
      >
      contact_enquiries: Table<
        {
          id: string
          name: string
          email: string
          phone: string | null
          subject: string
          message: string
          status: EnquiryStatus
          created_at: string
          updated_at: string
        },
        {
          id?: string
          name: string
          email: string
          phone?: string | null
          subject: string
          message: string
          status?: EnquiryStatus
          created_at?: string
          updated_at?: string
        },
        {
          name?: string
          email?: string
          phone?: string | null
          subject?: string
          message?: string
          status?: EnquiryStatus
          updated_at?: string
        }
      >
      collaboration_enquiries: Table<
        {
          id: string
          organization: string
          name: string
          email: string
          collaboration_type: string
          message: string
          status: EnquiryStatus
          created_at: string
          updated_at: string
        },
        {
          id?: string
          organization: string
          name: string
          email: string
          collaboration_type: string
          message: string
          status?: EnquiryStatus
          created_at?: string
          updated_at?: string
        },
        {
          organization?: string
          name?: string
          email?: string
          collaboration_type?: string
          message?: string
          status?: EnquiryStatus
          updated_at?: string
        }
      >
      community_teams: Table<
        CommunityTeamRecord,
        {
          id?: string
          title: string
          description?: string
          sort_order?: number
          created_at?: string
          updated_at?: string
        },
        {
          title?: string
          description?: string
          sort_order?: number
          updated_at?: string
        }
      >
      community_members: Table<
        CommunityMemberRecord,
        {
          id?: string
          name: string
          email?: string
          department: string
          designation?: string
          is_leader?: boolean
          leadership_role?: string | null
          status?: CommunityMemberStatus
          bio?: string | null
          skills?: string | null
          cohort?: string | null
          linkedin?: string | null
          phone?: string | null
          photo_url?: string | null
          extra_fields?: Json
          created_by?: string | null
          created_at?: string
          updated_at?: string
        },
        {
          name?: string
          email?: string
          department?: string
          designation?: string
          is_leader?: boolean
          leadership_role?: string | null
          status?: CommunityMemberStatus
          bio?: string | null
          skills?: string | null
          cohort?: string | null
          linkedin?: string | null
          phone?: string | null
          photo_url?: string | null
          extra_fields?: Json
          updated_at?: string
        }
      >
      site_feature_flags: Table<
        {
          key: string
          enabled: boolean
          description: string
          updated_by: string | null
          created_at: string
          updated_at: string
        },
        {
          key: string
          enabled: boolean
          description?: string
          updated_by?: string | null
          created_at?: string
          updated_at?: string
        },
        {
          enabled?: boolean
          description?: string
          updated_by?: string | null
          updated_at?: string
        }
      >
      admin_audit_logs: Table<
        {
          id: string
          actor_id: string | null
          actor: string
          actor_email: string | null
          area: 'Events' | 'Projects' | 'Check-In' | 'Club' | 'Opportunities'
          action: string
          created_at: string
          expires_at: string
        },
        {
          id?: string
          actor_id?: string | null
          actor: string
          actor_email?: string | null
          area: 'Events' | 'Projects' | 'Check-In' | 'Club' | 'Opportunities'
          action: string
          created_at?: string
          expires_at?: string
        },
        {
          actor_id?: string | null
          actor?: string
          actor_email?: string | null
          area?: 'Events' | 'Projects' | 'Check-In' | 'Club' | 'Opportunities'
          action?: string
          expires_at?: string
        }
      >
      site_settings: Table<
        {
          key: string
          value: Json
          updated_by: string | null
          updated_at: string
        },
        {
          key: string
          value: Json
          updated_by?: string | null
          updated_at?: string
        },
        {
          value?: Json
          updated_by?: string | null
          updated_at?: string
        }
      >
      newsletter_subscribers: Table<
        {
          id: string
          email: string
          source: string
          created_at: string
        },
        {
          id?: string
          email: string
          source?: string
          created_at?: string
        },
        {
          email?: string
          source?: string
        }
      >
      project_submissions: Table<
        {
          id: string
          title: string
          kind: 'Collaboration' | 'Prototype' | 'Research' | 'Open source'
          summary: string
          proposer_name: string
          proposer_email: string
          linkedin: string | null
          github: string | null
          review_status: 'Pending' | 'Approved' | 'Archived'
          submitted_at: string
        },
        {
          id?: string
          title: string
          kind?: 'Collaboration' | 'Prototype' | 'Research' | 'Open source'
          summary: string
          proposer_name: string
          proposer_email: string
          linkedin?: string | null
          github?: string | null
          review_status?: 'Pending' | 'Approved' | 'Archived'
          submitted_at?: string
        },
        {
          review_status?: 'Pending' | 'Approved' | 'Archived'
        }
      >
    }
    Views: {
      community_members_public: Table<
        PublicCommunityMemberRecord,
        never,
        never
      >
    }
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      verify_certificate: {
        Args: { p_uid: string }
        Returns: { certificate_uid: string; attendee_name: string; event_name: string; event_date: string; verified_at: string | null }[]
      }
      replace_community_members: {
        Args: { p_members: Json }
        Returns: CommunityMemberRecord[]
      }
      merge_community_members: {
        Args: { p_members: Json }
        Returns: CommunityMemberRecord[]
      }
      rename_community_team: {
        Args: {
          p_team_id: string
          p_new_title: string
          p_description: string
        }
        Returns: CommunityTeamRecord[]
      }
      assign_community_team_leader: {
        Args: { p_team_title: string; p_member_id: string | null }
        Returns: undefined
      }
      delete_community_team: {
        Args: { p_team_id: string; p_reassign_to?: string | null }
        Returns: undefined
      }
      register_for_event: {
        Args: { p_event_id: string; p_name: string; p_email: string; p_interest?: string | null }
        Returns: EventRegistrationRecord
      }
      check_in_event_attendee: {
        Args: { p_ticket_code: string }
        Returns: EventRegistrationRecord
      }
      review_event_upi_payment: {
        Args: { p_registration_id: string; p_approve: boolean }
        Returns: EventRegistrationRecord
      }
      set_event_attendee_check_in: {
        Args: { p_registration_id: string; p_checked_in: boolean }
        Returns: EventRegistrationRecord
      }
      submit_event_upi_utr: {
        Args: {
          p_ticket_code: string
          p_email: string
          p_utr: string
          p_expected_amount_paise?: number
        }
        Returns: UpiPaymentReceipt
      }
      verify_event_upi_payment: {
        Args: { p_registration_id: string; p_action: string }
        Returns: EventRegistrationRecord
      }
      lookup_event_ticket_status: {
        Args: { p_ticket_code: string; p_email: string }
        Returns: AttendeeTicketStatus
      }
      get_my_event_passes: {
        Args: Record<PropertyKey, never>
        Returns: AttendeeTicketStatus[]
      }
      ensure_my_checked_in_certificate: {
        Args: { p_registration_id: string }
        Returns: AttendeeCertificateSummary[]
      }
      get_my_event_certificates: {
        Args: Record<PropertyKey, never>
        Returns: AttendeeCertificateSummary[]
      }
      verify_public_certificate: {
        Args: { p_token: string }
        Returns: PublicCertificateVerification[]
      }
      admin_list_event_certificates: {
        Args: Record<PropertyKey, never>
        Returns: AdminEventCertificateRecord[]
      }
      revoke_event_certificate: {
        Args: { p_certificate_id: string; p_reason: string }
        Returns: EventCertificateRecord
      }
      reissue_event_certificate: {
        Args: { p_certificate_id: string; p_reason?: string | null }
        Returns: EventCertificateRecord
      }
    }
    Enums: {
      app_role: AppRole
      content_status: ContentStatus
      event_registration_status: EventRegistrationStatus
      event_attendee_status: EventAttendeeStatus
      application_status: ApplicationStatus
      enquiry_status: EnquiryStatus
    }
    CompositeTypes: Record<string, never>
  }
}

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row']

export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']

export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']
