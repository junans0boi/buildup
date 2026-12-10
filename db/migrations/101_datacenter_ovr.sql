-- probe 샘플(2026-12-10)로 확인한 항목: 넥슨이 계산한 포지션별 OVR, 대표 포지션, 양발 수준.
alter table datacenter_player
  add column position text,
  add column position_ovr jsonb,   -- {"ST":126,"LW":122,...,"SW":95,"GK":36}
  add column foot_left int,
  add column foot_right int;
comment on column datacenter_player.foot is '주발 L 또는 R';
