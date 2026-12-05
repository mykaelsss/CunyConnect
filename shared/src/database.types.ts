export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      assistant_answers: {
        Row: {
          created_at: string;
          message_id: string;
          private_answer_id: string | null;
          section_cid: string | null;
          shared_at: string | null;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          message_id: string;
          private_answer_id?: string | null;
          section_cid?: string | null;
          shared_at?: string | null;
          student_id: string;
        };
        Update: {
          created_at?: string;
          message_id?: string;
          private_answer_id?: string | null;
          section_cid?: string | null;
          shared_at?: string | null;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'assistant_answers_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      assistant_drafts: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          section_cid: string;
          section_name: string;
          sent_at: string | null;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id: string;
          section_cid: string;
          section_name: string;
          sent_at?: string | null;
          student_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          section_cid?: string;
          section_name?: string;
          sent_at?: string | null;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'assistant_drafts_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      assistant_question_uses: {
        Row: {
          day: string;
          student_id: string;
          used: number;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          student_id: string;
          used: number;
        };
        Update: {
          day?: string;
          student_id?: string;
          used?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'assistant_question_uses_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      campuses: {
        Row: {
          id: string;
          name: string;
          primary_color: string;
          secondary_color: string;
          short_code: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
          primary_color?: string;
          secondary_color?: string;
          short_code: string;
        };
        Update: {
          id?: string;
          name?: string;
          primary_color?: string;
          secondary_color?: string;
          short_code?: string;
        };
        Relationships: [];
      };
      catch_up_uses: {
        Row: {
          day: string;
          student_id: string;
          used: number;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          student_id: string;
          used: number;
        };
        Update: {
          day?: string;
          student_id?: string;
          used?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'catch_up_uses_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      club_announcements: {
        Row: {
          club_id: string;
          created_at: string;
          message_id: string;
          sender_name: string | null;
          sent_at: string;
          tagged_by: string;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          club_id: string;
          created_at?: string;
          message_id: string;
          sender_name?: string | null;
          sent_at?: string;
          tagged_by?: string;
          text: string;
        };
        Update: {
          club_id?: string;
          created_at?: string;
          message_id?: string;
          sender_name?: string | null;
          sent_at?: string;
          tagged_by?: string;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'club_announcements_club_id_fkey';
            columns: ['club_id'];
            isOneToOne: false;
            referencedRelation: 'clubs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'club_announcements_tagged_by_fkey';
            columns: ['tagged_by'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      club_email_blasts: {
        Row: {
          body: string;
          club_id: string;
          created_at: string;
          demo_count: number;
          id: string;
          recipient_count: number;
          sender_id: string;
          sent_count: number;
          subject: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          club_id: string;
          created_at?: string;
          demo_count: number;
          id?: string;
          recipient_count: number;
          sender_id: string;
          sent_count: number;
          subject: string;
        };
        Update: {
          body?: string;
          club_id?: string;
          created_at?: string;
          demo_count?: number;
          id?: string;
          recipient_count?: number;
          sender_id?: string;
          sent_count?: number;
          subject?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'club_email_blasts_club_id_fkey';
            columns: ['club_id'];
            isOneToOne: false;
            referencedRelation: 'clubs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'club_email_blasts_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      club_interests: {
        Row: {
          club_id: string;
          created_at: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          club_id: string;
          created_at?: string;
          student_id?: string;
        };
        Update: {
          club_id?: string;
          created_at?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'club_interests_club_id_fkey';
            columns: ['club_id'];
            isOneToOne: false;
            referencedRelation: 'clubs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'club_interests_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      club_join_requests: {
        Row: {
          club_id: string;
          created_at: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          club_id: string;
          created_at?: string;
          student_id?: string;
        };
        Update: {
          club_id?: string;
          created_at?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'club_join_requests_club_id_fkey';
            columns: ['club_id'];
            isOneToOne: false;
            referencedRelation: 'clubs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'club_join_requests_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      club_meetings: {
        Row: {
          club_id: string;
          days: string[];
          end_time: string;
          id: string;
          start_time: string;
        };
        ComputedFields: never;
        Insert: {
          club_id: string;
          days: string[];
          end_time: string;
          id?: string;
          start_time: string;
        };
        Update: {
          club_id?: string;
          days?: string[];
          end_time?: string;
          id?: string;
          start_time?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'club_meetings_club_id_fkey';
            columns: ['club_id'];
            isOneToOne: false;
            referencedRelation: 'clubs';
            referencedColumns: ['id'];
          },
        ];
      };
      club_members: {
        Row: {
          club_id: string;
          created_at: string;
          officer_title: string | null;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          club_id: string;
          created_at?: string;
          officer_title?: string | null;
          student_id?: string;
        };
        Update: {
          club_id?: string;
          created_at?: string;
          officer_title?: string | null;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'club_members_club_id_fkey';
            columns: ['club_id'];
            isOneToOne: false;
            referencedRelation: 'clubs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'club_members_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      clubs: {
        Row: {
          campus_id: string;
          categories: string[];
          description: string | null;
          directory_status: string;
          directory_url: string;
          id: string;
          meeting_mode: string | null;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          campus_id: string;
          categories?: string[];
          description?: string | null;
          directory_status: string;
          directory_url: string;
          id?: string;
          meeting_mode?: string | null;
          name: string;
        };
        Update: {
          campus_id?: string;
          categories?: string[];
          description?: string | null;
          directory_status?: string;
          directory_url?: string;
          id?: string;
          meeting_mode?: string | null;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'clubs_campus_id_fkey';
            columns: ['campus_id'];
            isOneToOne: false;
            referencedRelation: 'campuses';
            referencedColumns: ['id'];
          },
        ];
      };
      comment_likes: {
        Row: {
          comment_id: string;
          created_at: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          comment_id: string;
          created_at?: string;
          student_id?: string;
        };
        Update: {
          comment_id?: string;
          created_at?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'comment_likes_comment_id_fkey';
            columns: ['comment_id'];
            isOneToOne: false;
            referencedRelation: 'comments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comment_likes_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      comments: {
        Row: {
          author_id: string | null;
          body: string | null;
          created_at: string;
          deleted_at: string | null;
          id: string;
          parent_id: string | null;
          post_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          parent_id?: string | null;
          post_id: string;
        };
        Update: {
          author_id?: string | null;
          body?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          parent_id?: string | null;
          post_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'comments_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'comments_parent_on_same_post';
            columns: ['parent_id', 'post_id'];
            isOneToOne: false;
            referencedRelation: 'comments';
            referencedColumns: ['id', 'post_id'];
          },
          {
            foreignKeyName: 'comments_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
        ];
      };
      courses: {
        Row: {
          campus_id: string;
          id: string;
          number: string;
          subject: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          campus_id: string;
          id?: string;
          number: string;
          subject: string;
          title: string;
        };
        Update: {
          campus_id?: string;
          id?: string;
          number?: string;
          subject?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'courses_campus_id_fkey';
            columns: ['campus_id'];
            isOneToOne: false;
            referencedRelation: 'campuses';
            referencedColumns: ['id'];
          },
        ];
      };
      enrollments: {
        Row: {
          campus_id: string;
          created_at: string;
          section_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          campus_id: string;
          created_at?: string;
          section_id: string;
          student_id: string;
        };
        Update: {
          campus_id?: string;
          created_at?: string;
          section_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'enrollments_section_id_campus_id_fkey';
            columns: ['section_id', 'campus_id'];
            isOneToOne: false;
            referencedRelation: 'sections';
            referencedColumns: ['id', 'campus_id'];
          },
          {
            foreignKeyName: 'enrollments_student_id_campus_id_fkey';
            columns: ['student_id', 'campus_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id', 'home_campus_id'];
          },
        ];
      };
      event_attendees: {
        Row: {
          created_at: string;
          event_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          student_id?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'event_attendees_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'event_attendees_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      event_interests: {
        Row: {
          created_at: string;
          event_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          student_id?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'event_interests_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'event_interests_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      event_invites: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          invitee_id: string;
          inviter_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          invitee_id: string;
          inviter_id?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          invitee_id?: string;
          inviter_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'event_invites_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'event_invites_invitee_id_fkey';
            columns: ['invitee_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'event_invites_inviter_id_fkey';
            columns: ['inviter_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      event_views: {
        Row: {
          event_id: string;
          student_id: string;
          viewed_at: string;
        };
        ComputedFields: never;
        Insert: {
          event_id: string;
          student_id?: string;
          viewed_at?: string;
        };
        Update: {
          event_id?: string;
          student_id?: string;
          viewed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'event_views_event_id_fkey';
            columns: ['event_id'];
            isOneToOne: false;
            referencedRelation: 'events';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'event_views_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      events: {
        Row: {
          address: string | null;
          campus_id: string;
          club_id: string | null;
          created_at: string;
          description: string;
          ends_at: string | null;
          host_id: string;
          host_label: string | null;
          id: string;
          location: string;
          poster_path: string | null;
          scope: Database['public']['Enums']['event_scope'];
          starts_at: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          campus_id: string;
          club_id?: string | null;
          created_at?: string;
          description?: string;
          ends_at?: string | null;
          host_id?: string;
          host_label?: string | null;
          id?: string;
          location: string;
          poster_path?: string | null;
          scope?: Database['public']['Enums']['event_scope'];
          starts_at: string;
          title: string;
        };
        Update: {
          address?: string | null;
          campus_id?: string;
          club_id?: string | null;
          created_at?: string;
          description?: string;
          ends_at?: string | null;
          host_id?: string;
          host_label?: string | null;
          id?: string;
          location?: string;
          poster_path?: string | null;
          scope?: Database['public']['Enums']['event_scope'];
          starts_at?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'events_campus_id_fkey';
            columns: ['campus_id'];
            isOneToOne: false;
            referencedRelation: 'campuses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_club_id_fkey';
            columns: ['club_id'];
            isOneToOne: false;
            referencedRelation: 'clubs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'events_host_id_campus_id_fkey';
            columns: ['host_id', 'campus_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id', 'home_campus_id'];
          },
        ];
      };
      likes: {
        Row: {
          created_at: string;
          post_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          post_id: string;
          student_id?: string;
        };
        Update: {
          created_at?: string;
          post_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'likes_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'likes_student_id_fkey';
            columns: ['student_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      message_translations: {
        Row: {
          created_at: string;
          language: string;
          message_id: string;
          source_text: string;
          translated_text: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          language: string;
          message_id: string;
          source_text: string;
          translated_text: string;
        };
        Update: {
          created_at?: string;
          language?: string;
          message_id?: string;
          source_text?: string;
          translated_text?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          actor_id: string;
          comment_id: string | null;
          created_at: string;
          id: string;
          kind: string;
          others_count: number;
          post_id: string;
          read_at: string | null;
          recipient_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          comment_id?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          others_count?: number;
          post_id: string;
          read_at?: string | null;
          recipient_id: string;
        };
        Update: {
          actor_id?: string;
          comment_id?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          others_count?: number;
          post_id?: string;
          read_at?: string | null;
          recipient_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_comment_id_fkey';
            columns: ['comment_id'];
            isOneToOne: false;
            referencedRelation: 'comments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_recipient_id_fkey';
            columns: ['recipient_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      post_reports: {
        Row: {
          created_at: string;
          id: string;
          post_id: string;
          reason: string | null;
          reporter_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          post_id: string;
          reason?: string | null;
          reporter_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          post_id?: string;
          reason?: string | null;
          reporter_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'post_reports_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'post_reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id'];
          },
        ];
      };
      posts: {
        Row: {
          author_id: string;
          body: string;
          campus_id: string;
          created_at: string;
          id: string;
          photo_height: number | null;
          photo_path: string | null;
          photo_width: number | null;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string;
          body: string;
          campus_id: string;
          created_at?: string;
          id?: string;
          photo_height?: number | null;
          photo_path?: string | null;
          photo_width?: number | null;
        };
        Update: {
          author_id?: string;
          body?: string;
          campus_id?: string;
          created_at?: string;
          id?: string;
          photo_height?: number | null;
          photo_path?: string | null;
          photo_width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'posts_author_id_campus_id_fkey';
            columns: ['author_id', 'campus_id'];
            isOneToOne: false;
            referencedRelation: 'students';
            referencedColumns: ['id', 'home_campus_id'];
          },
          {
            foreignKeyName: 'posts_campus_id_fkey';
            columns: ['campus_id'];
            isOneToOne: false;
            referencedRelation: 'campuses';
            referencedColumns: ['id'];
          },
        ];
      };
      section_meetings: {
        Row: {
          days: string[];
          end_time: string;
          id: string;
          room: string | null;
          section_id: string;
          start_time: string;
        };
        ComputedFields: never;
        Insert: {
          days: string[];
          end_time: string;
          id?: string;
          room?: string | null;
          section_id: string;
          start_time: string;
        };
        Update: {
          days?: string[];
          end_time?: string;
          id?: string;
          room?: string | null;
          section_id?: string;
          start_time?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'section_meetings_section_id_fkey';
            columns: ['section_id'];
            isOneToOne: false;
            referencedRelation: 'sections';
            referencedColumns: ['id'];
          },
        ];
      };
      sections: {
        Row: {
          campus_id: string;
          class_number: number;
          course_id: string;
          id: string;
          instruction_mode: string;
          instructor: string | null;
          section_code: string;
          term_id: string;
        };
        ComputedFields: never;
        Insert: {
          campus_id: string;
          class_number: number;
          course_id: string;
          id?: string;
          instruction_mode: string;
          instructor?: string | null;
          section_code: string;
          term_id: string;
        };
        Update: {
          campus_id?: string;
          class_number?: number;
          course_id?: string;
          id?: string;
          instruction_mode?: string;
          instructor?: string | null;
          section_code?: string;
          term_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sections_campus_id_fkey';
            columns: ['campus_id'];
            isOneToOne: false;
            referencedRelation: 'campuses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sections_course_id_campus_id_fkey';
            columns: ['course_id', 'campus_id'];
            isOneToOne: false;
            referencedRelation: 'courses';
            referencedColumns: ['id', 'campus_id'];
          },
          {
            foreignKeyName: 'sections_term_id_fkey';
            columns: ['term_id'];
            isOneToOne: false;
            referencedRelation: 'terms';
            referencedColumns: ['id'];
          },
        ];
      };
      students: {
        Row: {
          bio: string | null;
          class_year: number | null;
          created_at: string;
          home_campus_id: string;
          id: string;
          major: string | null;
          name: string | null;
          photo_path: string | null;
          preferred_language: string | null;
          student_type: Database['public']['Enums']['student_type'] | null;
          transferred_from_campus_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          class_year?: number | null;
          created_at?: string;
          home_campus_id: string;
          id: string;
          major?: string | null;
          name?: string | null;
          photo_path?: string | null;
          preferred_language?: string | null;
          student_type?: Database['public']['Enums']['student_type'] | null;
          transferred_from_campus_id?: string | null;
        };
        Update: {
          bio?: string | null;
          class_year?: number | null;
          created_at?: string;
          home_campus_id?: string;
          id?: string;
          major?: string | null;
          name?: string | null;
          photo_path?: string | null;
          preferred_language?: string | null;
          student_type?: Database['public']['Enums']['student_type'] | null;
          transferred_from_campus_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'students_home_campus_id_fkey';
            columns: ['home_campus_id'];
            isOneToOne: false;
            referencedRelation: 'campuses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'students_transferred_from_campus_id_fkey';
            columns: ['transferred_from_campus_id'];
            isOneToOne: false;
            referencedRelation: 'campuses';
            referencedColumns: ['id'];
          },
        ];
      };
      terms: {
        Row: {
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
        };
        Update: {
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      assistant_today: { Args: Record<PropertyKey, never>; Returns: string };
      catch_up_today: { Args: Record<PropertyKey, never>; Returns: string };
      check_new_student_sign_up: { Args: { event: Json }; Returns: Json };
      claim_assistant_question: {
        Args: { daily_limit: number; student: string };
        Returns: boolean;
      };
      claim_catch_up: { Args: { daily_limit: number; student: string }; Returns: boolean };
      delete_comment: { Args: { comment: string }; Returns: string };
      event_invite_candidates: {
        Args: { event_id: string };
        Returns: {
          going: boolean;
          id: string;
          invited: boolean;
          name: string;
          photo_path: string;
        }[];
      };
      forget_assistant_answer: { Args: { message: string }; Returns: undefined };
      has_password: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_classmate: { Args: { other_id: string }; Returns: boolean };
      is_club_member: { Args: { club_id: string; officers_only?: boolean }; Returns: boolean };
      is_cuny_email: { Args: { email: string }; Returns: boolean };
      is_enrolled_in: { Args: { section_id: string }; Returns: boolean };
      list_events: {
        Args: { only_event_id?: string };
        Returns: {
          address: string;
          campus_id: string;
          campus_short_code: string;
          description: string;
          ends_at: string;
          going: boolean;
          going_count: number;
          host_id: string;
          host_label: string;
          host_name: string;
          id: string;
          interested: boolean;
          interested_count: number;
          invited_by: string;
          location: string;
          mutuals_going: Json;
          mutuals_going_count: number;
          poster_path: string;
          scope: Database['public']['Enums']['event_scope'];
          starts_at: string;
          title: string;
          viewed_at: string;
        }[];
      };
      mark_notifications_read: { Args: Record<PropertyKey, never>; Returns: undefined };
      post_comments: { Args: { post: string }; Returns: Json };
      profile_in_common: {
        Args: { other_id: string };
        Returns: {
          detail: string;
          id: string;
          kind: string;
          label: string;
        }[];
      };
      record_assistant_draft: {
        Args: {
          body: string;
          draft: string;
          section_cid: string;
          section_name: string;
          student: string;
        };
        Returns: undefined;
      };
      record_assistant_private_answer: {
        Args: { answer: string; message: string; section_cid: string };
        Returns: undefined;
      };
      record_event_view: { Args: { event_id: string }; Returns: undefined };
      refresh_like_notification: {
        Args: { comment: string; fresh: boolean; post: string; recipient: string };
        Returns: undefined;
      };
      release_assistant_draft_send: { Args: { draft: string }; Returns: undefined };
      release_assistant_question: { Args: { student: string }; Returns: undefined };
      release_assistant_share: { Args: { answer: string }; Returns: undefined };
      release_catch_up: { Args: { student: string }; Returns: undefined };
      search_everything: { Args: { query: string }; Returns: Json };
      search_students: {
        Args: { query: string };
        Returns: {
          class_year: number;
          id: string;
          major: string;
          name: string;
          photo_path: string;
        }[];
      };
      start_assistant_answer: { Args: { message: string; student: string }; Returns: boolean };
      start_assistant_draft_send: { Args: { draft: string; student: string }; Returns: Json };
      start_assistant_share: { Args: { answer: string; student: string }; Returns: Json };
    };
    Enums: {
      event_scope: 'campus' | 'cuny';
      student_type:
        'freshman' | 'transfer' | 'international' | 'returning_adult' | 'student_parent';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      event_scope: ['campus', 'cuny'],
      student_type: ['freshman', 'transfer', 'international', 'returning_adult', 'student_parent'],
    },
  },
} as const;
