
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ad_slots": {
                  Row: {
                    "alt_ko": string,"brand_id": string | null,"created_at": string,"creative_url": string,"disclosure_label": string,"ends_on": string | null,"id": string,"listed_at": string | null,"listed_by": string | null,"page_scope": string,"partner_id": string | null,"partner_name": string,"slot_key": string,"starts_on": string | null,"target_url": string
                  }
                  Insert: {
                    "alt_ko": string,"brand_id"?: string | null,"created_at"?: string,"creative_url": string,"disclosure_label"?: string,"ends_on"?: string | null,"id"?: string,"listed_at"?: string | null,"listed_by"?: string | null,"page_scope": string,"partner_id"?: string | null,"partner_name": string,"slot_key": string,"starts_on"?: string | null,"target_url": string
                  }
                  Update: {
                    "alt_ko"?: string,"brand_id"?: string | null,"created_at"?: string,"creative_url"?: string,"disclosure_label"?: string,"ends_on"?: string | null,"id"?: string,"listed_at"?: string | null,"listed_by"?: string | null,"page_scope"?: string,"partner_id"?: string | null,"partner_name"?: string,"slot_key"?: string,"starts_on"?: string | null,"target_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_slots_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ad_slots_listed_by_fkey"
      columns: ["listed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"analytics_events": {
                  Row: {
                    "channel_ref": string | null,"content_id": string | null,"dimension": Database["public"]['Enums']["claim_dimension"] | null,"event_name": Database["public"]['Enums']["event_name"],"id": number,"occurred_at": string,"payload": Json | null,"session_id": string
                  }
                  Insert: {
                    "channel_ref"?: string | null,"content_id"?: string | null,"dimension"?: Database["public"]['Enums']["claim_dimension"] | null,"event_name": Database["public"]['Enums']["event_name"],"id"?: never,"occurred_at"?: string,"payload"?: Json | null,"session_id": string
                  }
                  Update: {
                    "channel_ref"?: string | null,"content_id"?: string | null,"dimension"?: Database["public"]['Enums']["claim_dimension"] | null,"event_name"?: Database["public"]['Enums']["event_name"],"id"?: never,"occurred_at"?: string,"payload"?: Json | null,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "analytics_events_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "contents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "analytics_events_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "v_published_contents"
      referencedColumns: ["content_id"]
    }
                  ]
                },"app_config": {
                  Row: {
                    "key": string,"value": string
                  }
                  Insert: {
                    "key": string,"value": string
                  }
                  Update: {
                    "key"?: string,"value"?: string
                  }
                  Relationships: [
                    
                  ]
                },"approvals": {
                  Row: {
                    "actor_user_id": string,"created_at": string,"decision": Database["public"]['Enums']["approval_decision"],"entity_hash": string,"entity_id": string,"entity_type": string,"entity_version": number,"id": string,"note": string | null,"stage": string
                  }
                  Insert: {
                    "actor_user_id": string,"created_at"?: string,"decision": Database["public"]['Enums']["approval_decision"],"entity_hash": string,"entity_id": string,"entity_type": string,"entity_version": number,"id"?: string,"note"?: string | null,"stage": string
                  }
                  Update: {
                    "actor_user_id"?: string,"created_at"?: string,"decision"?: Database["public"]['Enums']["approval_decision"],"entity_hash"?: string,"entity_id"?: string,"entity_type"?: string,"entity_version"?: number,"id"?: string,"note"?: string | null,"stage"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "approvals_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"assets": {
                  Row: {
                    "asset_type": string | null,"content_id": string | null,"created_at": string,"id": string,"render_params": Json | null,"rights_status": Database["public"]['Enums']["rights_status"],"storage_path": string | null,"template_version": string | null,"updated_at": string
                  }
                  Insert: {
                    "asset_type"?: string | null,"content_id"?: string | null,"created_at"?: string,"id"?: string,"render_params"?: Json | null,"rights_status": Database["public"]['Enums']["rights_status"],"storage_path"?: string | null,"template_version"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "asset_type"?: string | null,"content_id"?: string | null,"created_at"?: string,"id"?: string,"render_params"?: Json | null,"rights_status"?: Database["public"]['Enums']["rights_status"],"storage_path"?: string | null,"template_version"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assets_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "contents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "v_published_contents"
      referencedColumns: ["content_id"]
    }
                  ]
                },"brands": {
                  Row: {
                    "country_code": string | null,"created_at": string,"id": string,"name": string,"name_ko": string | null,"slug": string,"test_drive_checked_at": string | null,"test_drive_url": string | null
                  }
                  Insert: {
                    "country_code"?: string | null,"created_at"?: string,"id"?: string,"name": string,"name_ko"?: string | null,"slug": string,"test_drive_checked_at"?: string | null,"test_drive_url"?: string | null
                  }
                  Update: {
                    "country_code"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"name_ko"?: string | null,"slug"?: string,"test_drive_checked_at"?: string | null,"test_drive_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"claim_evidence": {
                  Row: {
                    "claim_id": string,"created_at": string,"evidence_hash": string | null,"evidence_url": string | null,"excerpt": string | null,"id": string,"locator_type": string,"locator_value": string,"source_id": string,"source_revision_hash": string | null
                  }
                  Insert: {
                    "claim_id": string,"created_at"?: string,"evidence_hash"?: string | null,"evidence_url"?: string | null,"excerpt"?: string | null,"id"?: string,"locator_type": string,"locator_value": string,"source_id": string,"source_revision_hash"?: string | null
                  }
                  Update: {
                    "claim_id"?: string,"created_at"?: string,"evidence_hash"?: string | null,"evidence_url"?: string | null,"excerpt"?: string | null,"id"?: string,"locator_type"?: string,"locator_value"?: string,"source_id"?: string,"source_revision_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "claim_evidence_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "claims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "claim_evidence_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "v_claim_public"
      referencedColumns: ["claim_id"]
    },{
      foreignKeyName: "claim_evidence_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "v_claim_public_preview"
      referencedColumns: ["claim_id"]
    },{
      foreignKeyName: "claim_evidence_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    }
                  ]
                },"claim_verifications": {
                  Row: {
                    "claim_id": string | null,"evidence_source_id": string | null,"id": string,"method": Database["public"]['Enums']["verification_method"],"note": string | null,"result": Database["public"]['Enums']["verification_result"],"verified_at": string,"verified_by": string | null
                  }
                  Insert: {
                    "claim_id"?: string | null,"evidence_source_id"?: string | null,"id"?: string,"method": Database["public"]['Enums']["verification_method"],"note"?: string | null,"result": Database["public"]['Enums']["verification_result"],"verified_at"?: string,"verified_by"?: string | null
                  }
                  Update: {
                    "claim_id"?: string | null,"evidence_source_id"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["verification_method"],"note"?: string | null,"result"?: Database["public"]['Enums']["verification_result"],"verified_at"?: string,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "claim_verifications_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "claims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "claim_verifications_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "v_claim_public"
      referencedColumns: ["claim_id"]
    },{
      foreignKeyName: "claim_verifications_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "v_claim_public_preview"
      referencedColumns: ["claim_id"]
    },{
      foreignKeyName: "claim_verifications_evidence_source_id_fkey"
      columns: ["evidence_source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "claim_verifications_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"claims": {
                  Row: {
                    "agent_run_id": string | null,"claim_type": Database["public"]['Enums']["claim_type"],"confidence": number | null,"created_at": string,"dimension": Database["public"]['Enums']["claim_dimension"],"id": string,"intensity": number | null,"original_excerpt": string | null,"paraphrase_ko": string,"polarity": Database["public"]['Enums']["claim_polarity"] | null,"rejected_reason": string | null,"review_id": string,"reviewed_by": string | null,"status": Database["public"]['Enums']["claim_status"],"trim_dependent": boolean,"updated_at": string
                  }
                  Insert: {
                    "agent_run_id"?: string | null,"claim_type": Database["public"]['Enums']["claim_type"],"confidence"?: number | null,"created_at"?: string,"dimension": Database["public"]['Enums']["claim_dimension"],"id"?: string,"intensity"?: number | null,"original_excerpt"?: string | null,"paraphrase_ko": string,"polarity"?: Database["public"]['Enums']["claim_polarity"] | null,"rejected_reason"?: string | null,"review_id": string,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["claim_status"],"trim_dependent"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "agent_run_id"?: string | null,"claim_type"?: Database["public"]['Enums']["claim_type"],"confidence"?: number | null,"created_at"?: string,"dimension"?: Database["public"]['Enums']["claim_dimension"],"id"?: string,"intensity"?: number | null,"original_excerpt"?: string | null,"paraphrase_ko"?: string,"polarity"?: Database["public"]['Enums']["claim_polarity"] | null,"rejected_reason"?: string | null,"review_id"?: string,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["claim_status"],"trim_dependent"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "claims_agent_run_id_fkey"
      columns: ["agent_run_id"]
isOneToOne: false
      referencedRelation: "workflow_runs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "claims_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "review_dimension_votes"
      referencedColumns: ["review_id"]
    },{
      foreignKeyName: "claims_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "claims_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"consensus_snapshots": {
                  Row: {
                    "algorithm_version": string,"as_of": string,"dimension": Database["public"]['Enums']["claim_dimension"],"disagreement_index": number | null,"generation_id": string | null,"id": string,"is_latest": boolean,"neg": number,"neu": number,"pos": number,"review_count": number,"scope": Database["public"]['Enums']["consensus_scope"],"source_ids": (string)[] | null,"trim_split": Json | null
                  }
                  Insert: {
                    "algorithm_version": string,"as_of": string,"dimension": Database["public"]['Enums']["claim_dimension"],"disagreement_index"?: number | null,"generation_id"?: string | null,"id"?: string,"is_latest"?: boolean,"neg": number,"neu": number,"pos": number,"review_count": number,"scope": Database["public"]['Enums']["consensus_scope"],"source_ids"?: (string)[] | null,"trim_split"?: Json | null
                  }
                  Update: {
                    "algorithm_version"?: string,"as_of"?: string,"dimension"?: Database["public"]['Enums']["claim_dimension"],"disagreement_index"?: number | null,"generation_id"?: string | null,"id"?: string,"is_latest"?: boolean,"neg"?: number,"neu"?: number,"pos"?: number,"review_count"?: number,"scope"?: Database["public"]['Enums']["consensus_scope"],"source_ids"?: (string)[] | null,"trim_split"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"content_claims": {
                  Row: {
                    "claim_id": string,"content_id": string,"ordinal": number | null,"section_key": string
                  }
                  Insert: {
                    "claim_id": string,"content_id": string,"ordinal"?: number | null,"section_key": string
                  }
                  Update: {
                    "claim_id"?: string,"content_id"?: string,"ordinal"?: number | null,"section_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "content_claims_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "claims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "content_claims_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "v_claim_public"
      referencedColumns: ["claim_id"]
    },{
      foreignKeyName: "content_claims_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "v_claim_public_preview"
      referencedColumns: ["claim_id"]
    },{
      foreignKeyName: "content_claims_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "contents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "content_claims_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "v_published_contents"
      referencedColumns: ["content_id"]
    }
                  ]
                },"contents": {
                  Row: {
                    "body": NonNullable<Json>,"canonical_path": string,"content_hash": string | null,"created_at": string,"generated_by_run": string | null,"generation_ids": (string)[],"id": string,"locale": string,"page_type": Database["public"]['Enums']["page_type"],"preview_token": string | null,"published_at": string | null,"reviewed_by": string | null,"slug": string,"stale_reason": string | null,"status": Database["public"]['Enums']["content_status"],"title": string | null,"updated_at": string,"version": number
                  }
                  Insert: {
                    "body": NonNullable<Json>,"canonical_path": string,"content_hash"?: string | null,"created_at"?: string,"generated_by_run"?: string | null,"generation_ids": (string)[],"id"?: string,"locale"?: string,"page_type": Database["public"]['Enums']["page_type"],"preview_token"?: string | null,"published_at"?: string | null,"reviewed_by"?: string | null,"slug": string,"stale_reason"?: string | null,"status"?: Database["public"]['Enums']["content_status"],"title"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "body"?: NonNullable<Json>,"canonical_path"?: string,"content_hash"?: string | null,"created_at"?: string,"generated_by_run"?: string | null,"generation_ids"?: (string)[],"id"?: string,"locale"?: string,"page_type"?: Database["public"]['Enums']["page_type"],"preview_token"?: string | null,"published_at"?: string | null,"reviewed_by"?: string | null,"slug"?: string,"stale_reason"?: string | null,"status"?: Database["public"]['Enums']["content_status"],"title"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "contents_generated_by_run_fkey"
      columns: ["generated_by_run"]
isOneToOne: false
      referencedRelation: "workflow_runs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contents_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"dealer_channels": {
                  Row: {
                    "brand_id": string,"channel_url": string,"contract_end": string,"contract_start": string,"created_at": string,"dealer_name": string,"disclosure_label": string,"id": string,"listed_at": string | null,"listed_by": string | null,"updated_at": string
                  }
                  Insert: {
                    "brand_id": string,"channel_url": string,"contract_end": string,"contract_start": string,"created_at"?: string,"dealer_name": string,"disclosure_label"?: string,"id"?: string,"listed_at"?: string | null,"listed_by"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"channel_url"?: string,"contract_end"?: string,"contract_start"?: string,"created_at"?: string,"dealer_name"?: string,"disclosure_label"?: string,"id"?: string,"listed_at"?: string | null,"listed_by"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dealer_channels_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dealer_channels_listed_by_fkey"
      columns: ["listed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"discovery_edges": {
                  Row: {
                    "active": boolean,"created_at": string,"created_by": string | null,"edge_type": string,"from_generation_id": string,"id": string,"rank": number,"to_generation_id": string,"updated_at": string
                  }
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"edge_type": string,"from_generation_id": string,"id"?: string,"rank"?: number,"to_generation_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"created_by"?: string | null,"edge_type"?: string,"from_generation_id"?: string,"id"?: string,"rank"?: number,"to_generation_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discovery_edges_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discovery_edges_from_generation_id_fkey"
      columns: ["from_generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discovery_edges_from_generation_id_fkey"
      columns: ["from_generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_from_generation_id_fkey"
      columns: ["from_generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_from_generation_id_fkey"
      columns: ["from_generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_from_generation_id_fkey"
      columns: ["from_generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_from_generation_id_fkey"
      columns: ["from_generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_to_generation_id_fkey"
      columns: ["to_generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discovery_edges_to_generation_id_fkey"
      columns: ["to_generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_to_generation_id_fkey"
      columns: ["to_generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_to_generation_id_fkey"
      columns: ["to_generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_to_generation_id_fkey"
      columns: ["to_generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "discovery_edges_to_generation_id_fkey"
      columns: ["to_generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"event_rate_hits": {
                  Row: {
                    "bucket": string,"hits": number,"key_hash": string,"kind": string
                  }
                  Insert: {
                    "bucket": string,"hits"?: number,"key_hash": string,"kind": string
                  }
                  Update: {
                    "bucket"?: string,"hits"?: number,"key_hash"?: string,"kind"?: string
                  }
                  Relationships: [
                    
                  ]
                },"garage_items": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"generation_id": string,"id": string,"source_surface": string | null,"visitor_key_hash": string
                  }
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"generation_id": string,"id"?: string,"source_surface"?: string | null,"visitor_key_hash": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"generation_id"?: string,"id"?: string,"source_surface"?: string | null,"visitor_key_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "garage_items_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "garage_items_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "garage_items_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "garage_items_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "garage_items_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "garage_items_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"generations": {
                  Row: {
                    "code": string,"created_at": string,"end_year": number | null,"facelift_of": string | null,"global_launch_date": string | null,"id": string,"kr_launch_date": string | null,"listed_at": string | null,"listed_by": string | null,"slug": string,"start_year": number | null,"status": string,"updated_at": string,"vehicle_id": string | null
                  }
                  Insert: {
                    "code": string,"created_at"?: string,"end_year"?: number | null,"facelift_of"?: string | null,"global_launch_date"?: string | null,"id"?: string,"kr_launch_date"?: string | null,"listed_at"?: string | null,"listed_by"?: string | null,"slug": string,"start_year"?: number | null,"status"?: string,"updated_at"?: string,"vehicle_id"?: string | null
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"end_year"?: number | null,"facelift_of"?: string | null,"global_launch_date"?: string | null,"id"?: string,"kr_launch_date"?: string | null,"listed_at"?: string | null,"listed_by"?: string | null,"slug"?: string,"start_year"?: number | null,"status"?: string,"updated_at"?: string,"vehicle_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "generations_facelift_of_fkey"
      columns: ["facelift_of"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "generations_facelift_of_fkey"
      columns: ["facelift_of"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "generations_facelift_of_fkey"
      columns: ["facelift_of"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "generations_facelift_of_fkey"
      columns: ["facelift_of"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "generations_facelift_of_fkey"
      columns: ["facelift_of"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "generations_facelift_of_fkey"
      columns: ["facelift_of"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "generations_listed_by_fkey"
      columns: ["listed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "generations_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"markets": {
                  Row: {
                    "code": string,"currency_code": string | null,"locale": string | null,"name_ko": string | null
                  }
                  Insert: {
                    "code": string,"currency_code"?: string | null,"locale"?: string | null,"name_ko"?: string | null
                  }
                  Update: {
                    "code"?: string,"currency_code"?: string | null,"locale"?: string | null,"name_ko"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"publications": {
                  Row: {
                    "approved_by": string | null,"attempt_count": number,"channel": Database["public"]['Enums']["publication_channel"],"channel_url": string | null,"content_id": string | null,"external_id": string | null,"id": string,"idempotency_key": string | null,"last_error": string | null,"published_at": string | null,"scheduled_at": string | null,"status": string,"utm": Json | null
                  }
                  Insert: {
                    "approved_by"?: string | null,"attempt_count"?: number,"channel": Database["public"]['Enums']["publication_channel"],"channel_url"?: string | null,"content_id"?: string | null,"external_id"?: string | null,"id"?: string,"idempotency_key"?: string | null,"last_error"?: string | null,"published_at"?: string | null,"scheduled_at"?: string | null,"status": string,"utm"?: Json | null
                  }
                  Update: {
                    "approved_by"?: string | null,"attempt_count"?: number,"channel"?: Database["public"]['Enums']["publication_channel"],"channel_url"?: string | null,"content_id"?: string | null,"external_id"?: string | null,"id"?: string,"idempotency_key"?: string | null,"last_error"?: string | null,"published_at"?: string | null,"scheduled_at"?: string | null,"status"?: string,"utm"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "publications_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publications_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "contents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publications_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "v_published_contents"
      referencedColumns: ["content_id"]
    }
                  ]
                },"reviewers": {
                  Row: {
                    "channel_url": string | null,"country_code": string | null,"created_at": string,"display_name": string,"id": string,"publisher": string | null,"reviewer_type": string | null,"stats": Json | null,"updated_at": string
                  }
                  Insert: {
                    "channel_url"?: string | null,"country_code"?: string | null,"created_at"?: string,"display_name": string,"id"?: string,"publisher"?: string | null,"reviewer_type"?: string | null,"stats"?: Json | null,"updated_at"?: string
                  }
                  Update: {
                    "channel_url"?: string | null,"country_code"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"publisher"?: string | null,"reviewer_type"?: string | null,"stats"?: Json | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reviews": {
                  Row: {
                    "extracted_at": string | null,"generation_id": string | null,"id": string,"market_code": string | null,"reviewed_trim_id": string | null,"source_id": string | null,"status": Database["public"]['Enums']["review_status"],"summary": string | null,"test_conditions": Json | null
                  }
                  Insert: {
                    "extracted_at"?: string | null,"generation_id"?: string | null,"id"?: string,"market_code"?: string | null,"reviewed_trim_id"?: string | null,"source_id"?: string | null,"status"?: Database["public"]['Enums']["review_status"],"summary"?: string | null,"test_conditions"?: Json | null
                  }
                  Update: {
                    "extracted_at"?: string | null,"generation_id"?: string | null,"id"?: string,"market_code"?: string | null,"reviewed_trim_id"?: string | null,"source_id"?: string | null,"status"?: Database["public"]['Enums']["review_status"],"summary"?: string | null,"test_conditions"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_reviewed_trim_id_fkey"
      columns: ["reviewed_trim_id"]
isOneToOne: false
      referencedRelation: "browse_current_prices"
      referencedColumns: ["trim_id"]
    },{
      foreignKeyName: "reviews_reviewed_trim_id_fkey"
      columns: ["reviewed_trim_id"]
isOneToOne: false
      referencedRelation: "trims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    }
                  ]
                },"seed_runs": {
                  Row: {
                    "counts": NonNullable<Json>,"error": string | null,"finished_at": string | null,"id": string,"pruned": NonNullable<Json>,"started_at": string,"status": string,"target_host": string
                  }
                  Insert: {
                    "counts"?: NonNullable<Json>,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"pruned"?: NonNullable<Json>,"started_at"?: string,"status"?: string,"target_host": string
                  }
                  Update: {
                    "counts"?: NonNullable<Json>,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"pruned"?: NonNullable<Json>,"started_at"?: string,"status"?: string,"target_host"?: string
                  }
                  Relationships: [
                    
                  ]
                },"segments": {
                  Row: {
                    "body_type": string | null,"code": string,"default_weights": Json | null,"id": string,"name_ko": string
                  }
                  Insert: {
                    "body_type"?: string | null,"code": string,"default_weights"?: Json | null,"id"?: string,"name_ko": string
                  }
                  Update: {
                    "body_type"?: string | null,"code"?: string,"default_weights"?: Json | null,"id"?: string,"name_ko"?: string
                  }
                  Relationships: [
                    
                  ]
                },"source_snapshots": {
                  Row: {
                    "captured_at": string,"content_hash": string | null,"id": string,"metadata": Json | null,"parser_version": string | null,"retention_until": string,"source_id": string | null,"storage_ref": string | null
                  }
                  Insert: {
                    "captured_at"?: string,"content_hash"?: string | null,"id"?: string,"metadata"?: Json | null,"parser_version"?: string | null,"retention_until"?: string,"source_id"?: string | null,"storage_ref"?: string | null
                  }
                  Update: {
                    "captured_at"?: string,"content_hash"?: string | null,"id"?: string,"metadata"?: Json | null,"parser_version"?: string | null,"retention_until"?: string,"source_id"?: string | null,"storage_ref"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "source_snapshots_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    }
                  ]
                },"sources": {
                  Row: {
                    "canonical_url": string,"country_code": string | null,"created_at": string,"fetch_error": string | null,"id": string,"ingestion_method": Database["public"]['Enums']["ingestion_method"],"language": string | null,"metadata": Json | null,"published_at": string | null,"publisher": string | null,"raw_content_hash": string | null,"raw_ref": string | null,"reviewer_id": string | null,"rights_status": Database["public"]['Enums']["rights_status"],"source_type": Database["public"]['Enums']["source_type"],"status": Database["public"]['Enums']["source_status"],"title": string | null,"updated_at": string,"url_hash": string
                  }
                  Insert: {
                    "canonical_url": string,"country_code"?: string | null,"created_at"?: string,"fetch_error"?: string | null,"id"?: string,"ingestion_method": Database["public"]['Enums']["ingestion_method"],"language"?: string | null,"metadata"?: Json | null,"published_at"?: string | null,"publisher"?: string | null,"raw_content_hash"?: string | null,"raw_ref"?: string | null,"reviewer_id"?: string | null,"rights_status"?: Database["public"]['Enums']["rights_status"],"source_type": Database["public"]['Enums']["source_type"],"status"?: Database["public"]['Enums']["source_status"],"title"?: string | null,"updated_at"?: string,"url_hash": string
                  }
                  Update: {
                    "canonical_url"?: string,"country_code"?: string | null,"created_at"?: string,"fetch_error"?: string | null,"id"?: string,"ingestion_method"?: Database["public"]['Enums']["ingestion_method"],"language"?: string | null,"metadata"?: Json | null,"published_at"?: string | null,"publisher"?: string | null,"raw_content_hash"?: string | null,"raw_ref"?: string | null,"reviewer_id"?: string | null,"rights_status"?: Database["public"]['Enums']["rights_status"],"source_type"?: Database["public"]['Enums']["source_type"],"status"?: Database["public"]['Enums']["source_status"],"title"?: string | null,"updated_at"?: string,"url_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sources_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "reviewers"
      referencedColumns: ["id"]
    }
                  ]
                },"state_transitions": {
                  Row: {
                    "allowed_actor": Database["public"]['Enums']["actor_type"],"entity_type": string,"from_state": string,"to_state": string
                  }
                  Insert: {
                    "allowed_actor": Database["public"]['Enums']["actor_type"],"entity_type": string,"from_state": string,"to_state": string
                  }
                  Update: {
                    "allowed_actor"?: Database["public"]['Enums']["actor_type"],"entity_type"?: string,"from_state"?: string,"to_state"?: string
                  }
                  Relationships: [
                    
                  ]
                },"trim_mapping_dimensions": {
                  Row: {
                    "applicability": Database["public"]['Enums']["dimension_applicability"],"dimension": Database["public"]['Enums']["claim_dimension"],"mapping_id": string,"reason": string | null
                  }
                  Insert: {
                    "applicability": Database["public"]['Enums']["dimension_applicability"],"dimension": Database["public"]['Enums']["claim_dimension"],"mapping_id": string,"reason"?: string | null
                  }
                  Update: {
                    "applicability"?: Database["public"]['Enums']["dimension_applicability"],"dimension"?: Database["public"]['Enums']["claim_dimension"],"mapping_id"?: string,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trim_mapping_dimensions_mapping_id_fkey"
      columns: ["mapping_id"]
isOneToOne: false
      referencedRelation: "trim_mappings"
      referencedColumns: ["id"]
    }
                  ]
                },"trim_mappings": {
                  Row: {
                    "confidence": number | null,"created_at": string,"delta_notes": string | null,"equivalence": Database["public"]['Enums']["trim_equivalence"],"id": string,"kr_trim_id": string | null,"review_trim_id": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": string
                  }
                  Insert: {
                    "confidence"?: number | null,"created_at"?: string,"delta_notes"?: string | null,"equivalence": Database["public"]['Enums']["trim_equivalence"],"id"?: string,"kr_trim_id"?: string | null,"review_trim_id"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "confidence"?: number | null,"created_at"?: string,"delta_notes"?: string | null,"equivalence"?: Database["public"]['Enums']["trim_equivalence"],"id"?: string,"kr_trim_id"?: string | null,"review_trim_id"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trim_mappings_kr_trim_id_fkey"
      columns: ["kr_trim_id"]
isOneToOne: false
      referencedRelation: "browse_current_prices"
      referencedColumns: ["trim_id"]
    },{
      foreignKeyName: "trim_mappings_kr_trim_id_fkey"
      columns: ["kr_trim_id"]
isOneToOne: false
      referencedRelation: "trims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trim_mappings_review_trim_id_fkey"
      columns: ["review_trim_id"]
isOneToOne: false
      referencedRelation: "browse_current_prices"
      referencedColumns: ["trim_id"]
    },{
      foreignKeyName: "trim_mappings_review_trim_id_fkey"
      columns: ["review_trim_id"]
isOneToOne: false
      referencedRelation: "trims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trim_mappings_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"trim_price_history": {
                  Row: {
                    "created_at": string,"currency": string,"id": string,"price": number,"source_id": string | null,"trim_id": string | null,"valid_from": string,"valid_to": string | null,"vat_status": string,"verified_at": string | null
                  }
                  Insert: {
                    "created_at"?: string,"currency": string,"id"?: string,"price": number,"source_id"?: string | null,"trim_id"?: string | null,"valid_from": string,"valid_to"?: string | null,"vat_status"?: string,"verified_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"id"?: string,"price"?: number,"source_id"?: string | null,"trim_id"?: string | null,"valid_from"?: string,"valid_to"?: string | null,"vat_status"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trim_price_history_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trim_price_history_trim_id_fkey"
      columns: ["trim_id"]
isOneToOne: false
      referencedRelation: "browse_current_prices"
      referencedColumns: ["trim_id"]
    },{
      foreignKeyName: "trim_price_history_trim_id_fkey"
      columns: ["trim_id"]
isOneToOne: false
      referencedRelation: "trims"
      referencedColumns: ["id"]
    }
                  ]
                },"trims": {
                  Row: {
                    "active": boolean,"created_at": string,"drivetrain": string | null,"generation_id": string | null,"id": string,"market_code": string | null,"name": string,"official_source_id": string | null,"powertrain": Json | null,"specs": Json | null,"specs_checked_at": string | null,"specs_source_url": string | null,"updated_at": string,"verified_at": string | null,"verified_by": string | null
                  }
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"drivetrain"?: string | null,"generation_id"?: string | null,"id"?: string,"market_code"?: string | null,"name": string,"official_source_id"?: string | null,"powertrain"?: Json | null,"specs"?: Json | null,"specs_checked_at"?: string | null,"specs_source_url"?: string | null,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"drivetrain"?: string | null,"generation_id"?: string | null,"id"?: string,"market_code"?: string | null,"name"?: string,"official_source_id"?: string | null,"powertrain"?: Json | null,"specs"?: Json | null,"specs_checked_at"?: string | null,"specs_source_url"?: string | null,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_market_code_fkey"
      columns: ["market_code"]
isOneToOne: false
      referencedRelation: "markets"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "trims_official_source_id_fkey"
      columns: ["official_source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trims_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"users": {
                  Row: {
                    "active": boolean,"app_role": Database["public"]['Enums']["app_role"],"created_at": string,"display_name": string | null,"id": string,"updated_at": string
                  }
                  Insert: {
                    "active"?: boolean,"app_role": Database["public"]['Enums']["app_role"],"created_at"?: string,"display_name"?: string | null,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"app_role"?: Database["public"]['Enums']["app_role"],"created_at"?: string,"display_name"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vehicle_images": {
                  Row: {
                    "alt_ko": string | null,"author": string | null,"blur_regions": NonNullable<Json>,"changes": string | null,"checked_at": string | null,"checked_by": string | null,"created_at": string,"generation_id": string,"human_checked": boolean,"id": string,"image_url": string | null,"license": string,"license_url": string | null,"retrieved_at": string,"sort_order": number,"source_page_url": string,"storage_path": string | null,"trim_id": string | null,"updated_at": string,"withdrawn_at": string | null
                  }
                  Insert: {
                    "alt_ko"?: string | null,"author"?: string | null,"blur_regions"?: NonNullable<Json>,"changes"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"generation_id": string,"human_checked"?: boolean,"id"?: string,"image_url"?: string | null,"license": string,"license_url"?: string | null,"retrieved_at": string,"sort_order"?: number,"source_page_url": string,"storage_path"?: string | null,"trim_id"?: string | null,"updated_at"?: string,"withdrawn_at"?: string | null
                  }
                  Update: {
                    "alt_ko"?: string | null,"author"?: string | null,"blur_regions"?: NonNullable<Json>,"changes"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"generation_id"?: string,"human_checked"?: boolean,"id"?: string,"image_url"?: string | null,"license"?: string,"license_url"?: string | null,"retrieved_at"?: string,"sort_order"?: number,"source_page_url"?: string,"storage_path"?: string | null,"trim_id"?: string | null,"updated_at"?: string,"withdrawn_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicle_images_checked_by_fkey"
      columns: ["checked_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicle_images_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicle_images_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "vehicle_images_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "vehicle_images_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "vehicle_images_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "vehicle_images_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "vehicle_images_trim_id_fkey"
      columns: ["trim_id"]
isOneToOne: false
      referencedRelation: "browse_current_prices"
      referencedColumns: ["trim_id"]
    },{
      foreignKeyName: "vehicle_images_trim_id_fkey"
      columns: ["trim_id"]
isOneToOne: false
      referencedRelation: "trims"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicles": {
                  Row: {
                    "brand_id": string | null,"created_at": string,"id": string,"model_name": string,"model_name_ko": string | null,"segment_id": string | null,"slug": string,"status": string,"tier": string,"updated_at": string
                  }
                  Insert: {
                    "brand_id"?: string | null,"created_at"?: string,"id"?: string,"model_name": string,"model_name_ko"?: string | null,"segment_id"?: string | null,"slug": string,"status"?: string,"tier"?: string,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string | null,"created_at"?: string,"id"?: string,"model_name"?: string,"model_name_ko"?: string | null,"segment_id"?: string | null,"slug"?: string,"status"?: string,"tier"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicles_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicles_segment_id_fkey"
      columns: ["segment_id"]
isOneToOne: false
      referencedRelation: "segments"
      referencedColumns: ["id"]
    }
                  ]
                },"workflow_runs": {
                  Row: {
                    "actor_type": Database["public"]['Enums']["actor_type"],"actor_user_id": string | null,"cost_usd": number | null,"ended_at": string | null,"entity_id": string | null,"entity_type": string | null,"error": string | null,"from_state": string | null,"id": string,"input_hash": string | null,"input_tokens": number | null,"job_type": string,"latency_ms": number | null,"metrics": Json | null,"model_id": string | null,"model_provider": string | null,"output_tokens": number | null,"prompt_version": string | null,"started_at": string,"status": string,"to_state": string | null
                  }
                  Insert: {
                    "actor_type": Database["public"]['Enums']["actor_type"],"actor_user_id"?: string | null,"cost_usd"?: number | null,"ended_at"?: string | null,"entity_id"?: string | null,"entity_type"?: string | null,"error"?: string | null,"from_state"?: string | null,"id"?: string,"input_hash"?: string | null,"input_tokens"?: number | null,"job_type": string,"latency_ms"?: number | null,"metrics"?: Json | null,"model_id"?: string | null,"model_provider"?: string | null,"output_tokens"?: number | null,"prompt_version"?: string | null,"started_at"?: string,"status": string,"to_state"?: string | null
                  }
                  Update: {
                    "actor_type"?: Database["public"]['Enums']["actor_type"],"actor_user_id"?: string | null,"cost_usd"?: number | null,"ended_at"?: string | null,"entity_id"?: string | null,"entity_type"?: string | null,"error"?: string | null,"from_state"?: string | null,"id"?: string,"input_hash"?: string | null,"input_tokens"?: number | null,"job_type"?: string,"latency_ms"?: number | null,"metrics"?: Json | null,"model_id"?: string | null,"model_provider"?: string | null,"output_tokens"?: number | null,"prompt_version"?: string | null,"started_at"?: string,"status"?: string,"to_state"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "workflow_runs_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "browse_current_prices": {
                  Row: {
                    "currency": string | null,"drivetrain": string | null,"generation_id": string | null,"powertrain": Json | null,"price": number | null,"trim_id": string | null,"trim_name": string | null,"valid_from": string | null,"vat_status": string | null,"verified_at": string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "trims_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"published_generations": {
                  Row: {
                    "generation_id": string | null
                  }
                  Relationships: [
                    
                  ]
                },"review_dimension_votes": {
                  Row: {
                    "applicability": Database["public"]['Enums']["dimension_applicability"] | null,"claim_ids": (string)[] | null,"dimension": Database["public"]['Enums']["claim_dimension"] | null,"generation_id": string | null,"polarity": Database["public"]['Enums']["claim_polarity"] | null,"review_id": string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"v_ad_slots": {
                  Row: {
                    "alt_ko": string | null,"brand_slug": string | null,"creative_url": string | null,"disclosure_label": string | null,"page_scope": string | null,"partner_name": string | null,"slot_key": string | null,"target_url": string | null
                  }
                  Relationships: [
                    
                  ]
                },"v_browse_hub": {
                  Row: {
                    "body_type": string | null,"brand_name": string | null,"brand_name_ko": string | null,"brand_slug": string | null,"brand_test_drive_url": string | null,"generation_code": string | null,"generation_id": string | null,"generation_slug": string | null,"has_review_intelligence": boolean | null,"kr_launch_date": string | null,"kr_trims": Json | null,"model_name": string | null,"model_name_ko": string | null,"model_slug": string | null,"segment_code": string | null,"segment_name_ko": string | null,"start_year": number | null,"tier": string | null
                  }
                  Relationships: [
                    
                  ]
                },"v_claim_public": {
                  Row: {
                    "canonical_url": string | null,"claim_id": string | null,"claim_type": Database["public"]['Enums']["claim_type"] | null,"country_code": string | null,"dimension": Database["public"]['Enums']["claim_dimension"] | null,"evidence_url": string | null,"generation_id": string | null,"generation_slug": string | null,"intensity": number | null,"locator_type": string | null,"locator_value": string | null,"mapping_equivalence": Database["public"]['Enums']["trim_equivalence"] | null,"paraphrase_ko": string | null,"polarity": Database["public"]['Enums']["claim_polarity"] | null,"published_at": string | null,"publisher": string | null,"review_market_code": string | null,"reviewed_trim_name": string | null,"source_type": Database["public"]['Enums']["source_type"] | null,"trim_dependent": boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"v_claim_public_preview": {
                  Row: {
                    "canonical_url": string | null,"claim_id": string | null,"claim_type": Database["public"]['Enums']["claim_type"] | null,"country_code": string | null,"dimension": Database["public"]['Enums']["claim_dimension"] | null,"evidence_url": string | null,"generation_id": string | null,"generation_slug": string | null,"intensity": number | null,"locator_type": string | null,"locator_value": string | null,"mapping_equivalence": Database["public"]['Enums']["trim_equivalence"] | null,"paraphrase_ko": string | null,"polarity": Database["public"]['Enums']["claim_polarity"] | null,"published_at": string | null,"publisher": string | null,"review_market_code": string | null,"reviewed_trim_name": string | null,"source_type": Database["public"]['Enums']["source_type"] | null,"trim_dependent": boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "reviews_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"v_compare": {
                  Row: {
                    "a_as_of": string | null,"a_disagreement_index": number | null,"a_grade": string | null,"a_insufficient": boolean | null,"a_neg": number | null,"a_neu": number | null,"a_pos": number | null,"a_review_count": number | null,"a_source_count": number | null,"b_as_of": string | null,"b_disagreement_index": number | null,"b_grade": string | null,"b_insufficient": boolean | null,"b_neg": number | null,"b_neu": number | null,"b_pos": number | null,"b_review_count": number | null,"b_source_count": number | null,"dimension": Database["public"]['Enums']["claim_dimension"] | null,"generation_a_slug": string | null,"generation_b_slug": string | null,"scope": Database["public"]['Enums']["consensus_scope"] | null
                  }
                  Relationships: [
                    
                  ]
                },"v_compare_preview": {
                  Row: {
                    "a_as_of": string | null,"a_disagreement_index": number | null,"a_grade": string | null,"a_insufficient": boolean | null,"a_neg": number | null,"a_neu": number | null,"a_pos": number | null,"a_review_count": number | null,"a_source_count": number | null,"b_as_of": string | null,"b_disagreement_index": number | null,"b_grade": string | null,"b_insufficient": boolean | null,"b_neg": number | null,"b_neu": number | null,"b_pos": number | null,"b_review_count": number | null,"b_source_count": number | null,"dimension": Database["public"]['Enums']["claim_dimension"] | null,"generation_a_slug": string | null,"generation_b_slug": string | null,"scope": Database["public"]['Enums']["consensus_scope"] | null
                  }
                  Relationships: [
                    
                  ]
                },"v_consensus_latest": {
                  Row: {
                    "algorithm_version": string | null,"as_of": string | null,"dimension": Database["public"]['Enums']["claim_dimension"] | null,"disagreement_index": number | null,"generation_id": string | null,"generation_slug": string | null,"grade": string | null,"insufficient": boolean | null,"neg": number | null,"neu": number | null,"pos": number | null,"review_count": number | null,"scope": Database["public"]['Enums']["consensus_scope"] | null,"source_count": number | null,"trim_split": Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"v_consensus_latest_preview": {
                  Row: {
                    "algorithm_version": string | null,"as_of": string | null,"dimension": Database["public"]['Enums']["claim_dimension"] | null,"disagreement_index": number | null,"generation_id": string | null,"generation_slug": string | null,"grade": string | null,"insufficient": boolean | null,"neg": number | null,"neu": number | null,"pos": number | null,"review_count": number | null,"scope": Database["public"]['Enums']["consensus_scope"] | null,"source_count": number | null,"trim_split": Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "generations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_browse_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_discover_cards"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_trim_deltas_preview"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub"
      referencedColumns: ["generation_id"]
    },{
      foreignKeyName: "consensus_snapshots_generation_id_fkey"
      columns: ["generation_id"]
isOneToOne: false
      referencedRelation: "v_vehicle_hub_preview"
      referencedColumns: ["generation_id"]
    }
                  ]
                },"v_dealer_channels": {
                  Row: {
                    "brand_name": string | null,"brand_name_ko": string | null,"brand_slug": string | null,"channel_id": string | null,"channel_url": string | null,"contract_end": string | null,"contract_start": string | null,"dealer_name": string | null,"disclosure_label": string | null
                  }
                  Relationships: [
                    
                  ]
                },"v_discover_cards": {
                  Row: {
                    "body_type": string | null,"brand_name": string | null,"brand_name_ko": string | null,"brand_slug": string | null,"fuels": (string)[] | null,"generation_code": string | null,"generation_id": string | null,"generation_slug": string | null,"has_review_intelligence": boolean | null,"image_author": string | null,"image_license": string | null,"image_source_page_url": string | null,"image_storage_path": string | null,"image_url": string | null,"listed_at": string | null,"model_name": string | null,"model_name_ko": string | null,"model_slug": string | null,"priced_trim_count": number | null,"prices_vat_not_stated": boolean | null,"prices_verified_at": string | null,"segment_code": string | null,"start_price": number | null,"tier": string | null,"top_price": number | null
                  }
                  Relationships: [
                    
                  ]
                },"v_discovery_next": {
                  Row: {
                    "brand_name": string | null,"brand_name_ko": string | null,"brand_slug": string | null,"edge_type": string | null,"from_generation_slug": string | null,"generation_code": string | null,"image_author": string | null,"image_license": string | null,"image_storage_path": string | null,"image_url": string | null,"model_name": string | null,"model_name_ko": string | null,"model_slug": string | null,"prices_vat_not_stated": boolean | null,"rank": number | null,"start_price": number | null,"tier": string | null,"to_generation_slug": string | null
                  }
                  Relationships: [
                    
                  ]
                },"v_published_contents": {
                  Row: {
                    "body": Json | null,"canonical_path": string | null,"content_id": string | null,"generation_slugs": (string)[] | null,"locale": string | null,"page_type": Database["public"]['Enums']["page_type"] | null,"published_at": string | null,"slug": string | null,"title": string | null,"updated_at": string | null,"version": number | null
                  }
                  Insert: {
                           "body"?: Json | null,"canonical_path"?: string | null,"content_id"?: string | null,"generation_slugs"?: never,"locale"?: string | null,"page_type"?: Database["public"]['Enums']["page_type"] | null,"published_at"?: string | null,"slug"?: string | null,"title"?: string | null,"updated_at"?: string | null,"version"?: number | null
                         }
                        Update: {
                           "body"?: Json | null,"canonical_path"?: string | null,"content_id"?: string | null,"generation_slugs"?: never,"locale"?: string | null,"page_type"?: Database["public"]['Enums']["page_type"] | null,"published_at"?: string | null,"slug"?: string | null,"title"?: string | null,"updated_at"?: string | null,"version"?: number | null
                         }
                        Relationships: [
                    
                  ]
                },"v_trim_deltas": {
                  Row: {
                    "delta_notes": string | null,"equivalence": Database["public"]['Enums']["trim_equivalence"] | null,"generation_slug": string | null,"kr_trim_name": string | null,"review_market_code": string | null,"review_trim_name": string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trims_market_code_fkey"
      columns: ["review_market_code"]
isOneToOne: false
      referencedRelation: "markets"
      referencedColumns: ["code"]
    }
                  ]
                },"v_trim_deltas_preview": {
                  Row: {
                    "delta_notes": string | null,"equivalence": Database["public"]['Enums']["trim_equivalence"] | null,"generation_id": string | null,"generation_slug": string | null,"kr_trim_name": string | null,"review_market_code": string | null,"review_trim_name": string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trims_market_code_fkey"
      columns: ["review_market_code"]
isOneToOne: false
      referencedRelation: "markets"
      referencedColumns: ["code"]
    }
                  ]
                },"v_vehicle_hub": {
                  Row: {
                    "brand_name": string | null,"brand_name_ko": string | null,"brand_slug": string | null,"competitor_slugs": Json | null,"consensus": Json | null,"generation_code": string | null,"generation_id": string | null,"generation_slug": string | null,"kr_launch_date": string | null,"kr_trims": Json | null,"model_name": string | null,"model_name_ko": string | null,"model_slug": string | null,"segment_code": string | null
                  }
                  Relationships: [
                    
                  ]
                },"v_vehicle_hub_preview": {
                  Row: {
                    "brand_name": string | null,"brand_name_ko": string | null,"brand_slug": string | null,"competitor_slugs": Json | null,"consensus": Json | null,"generation_code": string | null,"generation_id": string | null,"generation_slug": string | null,"kr_launch_date": string | null,"kr_trims": Json | null,"model_name": string | null,"model_name_ko": string | null,"model_slug": string | null,"segment_code": string | null
                  }
                  Relationships: [
                    
                  ]
                },"v_vehicle_images": {
                  Row: {
                    "alt_ko": string | null,"author": string | null,"changes": string | null,"generation_slug": string | null,"image_id": string | null,"image_url": string | null,"license": string | null,"license_url": string | null,"sort_order": number | null,"source_page_url": string | null,"storage_path": string | null,"trim_id": string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicle_images_trim_id_fkey"
      columns: ["trim_id"]
isOneToOne: false
      referencedRelation: "browse_current_prices"
      referencedColumns: ["trim_id"]
    },{
      foreignKeyName: "vehicle_images_trim_id_fkey"
      columns: ["trim_id"]
isOneToOne: false
      referencedRelation: "trims"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "app_config_num":
{ Args: { "p_key": string }; Returns: number
                           },
"check_publish_gate":
{ Args: { "p_content_id": string }; Returns: boolean
                           },
"content_hash":
{ Args: { "p_content_id": string }; Returns: string
                           },
"current_app_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"disagreement_grade":
{ Args: { "p_index": number }; Returns: string
                           },
"event_rate_check":
{ Args: { "p_ip_hash": string,"p_ip_per_minute": number,"p_session_hash": string,"p_session_per_hour": number }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_editor":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"publish_gate_report":
{ Args: { "p_content_id": string }; Returns: Json
                           },
"replace_consensus_snapshots":
{ Args: { "p_as_of": string,"p_generation_id": string,"p_rows": Json }; Returns: number
                           },
"transition":
{ Args: { "p_actor": Database["public"]['Enums']["actor_type"],"p_actor_user_id"?: string,"p_entity_id": string,"p_entity_type": string,"p_note"?: string,"p_to_state": string }; Returns: string
                           }
          }
          Enums: {
            "actor_type": "HUMAN"|"SERVICE_AGENT"|"SYSTEM","app_role": "ADMIN"|"EDITOR"|"SERVICE_AGENT","approval_decision": "APPROVE"|"REJECT","claim_dimension": "RIDE"|"HANDLING"|"NVH"|"POWERTRAIN"|"EFFICIENCY"|"INTERIOR_QUALITY"|"INFOTAINMENT"|"SECOND_ROW"|"CARGO"|"VALUE"|"AS_NETWORK"|"RESIDUAL"|"PROMOTION_VOLATILITY"|"KR_OPTION_FIT","claim_polarity": "POS"|"NEU"|"NEG","claim_status": "EXTRACTED"|"APPROVED"|"REJECTED","claim_type": "FACT"|"OPINION"|"COMPARISON","consensus_scope": "GLOBAL"|"KR_APPLICABLE","content_status": "IDEA"|"INGESTED"|"DRAFT"|"FACT_CHECK"|"RIGHTS_CHECK"|"REVIEW_REQUIRED"|"APPROVED"|"SCHEDULED"|"PUBLISHED"|"UPDATE_REQUIRED"|"ARCHIVED","dimension_applicability": "APPLICABLE"|"PARTIAL"|"NOT_APPLICABLE","event_name": "VIEW"|"WEIGHT_CHANGE"|"CLAIM_CLICK"|"SOURCE_CLICK"|"OUTBOUND_CLICK"|"DISCOVER_VIEW"|"CARD_IMPRESSION"|"VEHICLE_OPEN"|"SAVE"|"UNSAVE"|"NEXT_CAR_CLICK"|"GARAGE_VIEW"|"GARAGE_COMPARE_START","ingestion_method": "ARTICLE"|"MANUAL_NOTE"|"MANUAL_TEXT","page_type": "VEHICLE_HUB"|"GLOBAL_REVIEWS"|"COMPARE","publication_channel": "WEB","review_status": "EXTRACTED"|"MATCHED"|"NEEDS_HUMAN"|"MAPPED","rights_status": "UNKNOWN"|"LINK_ONLY"|"LICENSED"|"OWN"|"RESTRICTED","source_status": "NEW"|"RIGHTS_CHECK"|"INGESTED"|"EXTRACTED"|"ARCHIVED","source_type": "ARTICLE"|"VIDEO"|"OFFICIAL"|"NEWS"|"RECALL","trim_equivalence": "SAME"|"CLOSE"|"DIFFERENT_POWERTRAIN"|"NOT_SOLD"|"UNKNOWN","verification_method": "OEM_DOC"|"OFFICIAL_SPEC"|"HUMAN","verification_result": "VERIFIED"|"CONFLICT"|"UNVERIFIABLE"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "actor_type": ["HUMAN", "SERVICE_AGENT", "SYSTEM"],"app_role": ["ADMIN", "EDITOR", "SERVICE_AGENT"],"approval_decision": ["APPROVE", "REJECT"],"claim_dimension": ["RIDE", "HANDLING", "NVH", "POWERTRAIN", "EFFICIENCY", "INTERIOR_QUALITY", "INFOTAINMENT", "SECOND_ROW", "CARGO", "VALUE", "AS_NETWORK", "RESIDUAL", "PROMOTION_VOLATILITY", "KR_OPTION_FIT"],"claim_polarity": ["POS", "NEU", "NEG"],"claim_status": ["EXTRACTED", "APPROVED", "REJECTED"],"claim_type": ["FACT", "OPINION", "COMPARISON"],"consensus_scope": ["GLOBAL", "KR_APPLICABLE"],"content_status": ["IDEA", "INGESTED", "DRAFT", "FACT_CHECK", "RIGHTS_CHECK", "REVIEW_REQUIRED", "APPROVED", "SCHEDULED", "PUBLISHED", "UPDATE_REQUIRED", "ARCHIVED"],"dimension_applicability": ["APPLICABLE", "PARTIAL", "NOT_APPLICABLE"],"event_name": ["VIEW", "WEIGHT_CHANGE", "CLAIM_CLICK", "SOURCE_CLICK", "OUTBOUND_CLICK", "DISCOVER_VIEW", "CARD_IMPRESSION", "VEHICLE_OPEN", "SAVE", "UNSAVE", "NEXT_CAR_CLICK", "GARAGE_VIEW", "GARAGE_COMPARE_START"],"ingestion_method": ["ARTICLE", "MANUAL_NOTE", "MANUAL_TEXT"],"page_type": ["VEHICLE_HUB", "GLOBAL_REVIEWS", "COMPARE"],"publication_channel": ["WEB"],"review_status": ["EXTRACTED", "MATCHED", "NEEDS_HUMAN", "MAPPED"],"rights_status": ["UNKNOWN", "LINK_ONLY", "LICENSED", "OWN", "RESTRICTED"],"source_status": ["NEW", "RIGHTS_CHECK", "INGESTED", "EXTRACTED", "ARCHIVED"],"source_type": ["ARTICLE", "VIDEO", "OFFICIAL", "NEWS", "RECALL"],"trim_equivalence": ["SAME", "CLOSE", "DIFFERENT_POWERTRAIN", "NOT_SOLD", "UNKNOWN"],"verification_method": ["OEM_DOC", "OFFICIAL_SPEC", "HUMAN"],"verification_result": ["VERIFIED", "CONFLICT", "UNVERIFIABLE"]
          }
        }
} as const
