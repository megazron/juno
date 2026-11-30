"""Fetch the VSCO 2 Community Edition (CC0, github.com/sgossner/VSCO-2-CE) samples the score uses.
Only the files listed here are downloaded. Usage: python3 -I vsco_fetch.py TREE.json OUTDIR"""
import json, os, re, sys, urllib.parse, urllib.request
tree, out = sys.argv[1], sys.argv[2]
files = [e['path'] for e in json.load(open(tree))['tree'] if e['type'] == 'blob']
# instrument key: (folder, regex the file name must match)
PICK = {
  'cello_sus':   ('Strings/Cello Section/susvib', r'_v3_1\.wav$'),
  'cello_spic':  ('Strings/Cello Section/spic', r'_v2_RR1\.wav$'),
  'cello_pizz':  ('Strings/Cello Section/pizzT', r'_v2_RR1\.wav$'),
  'cello_trem':  ('Strings/Cello Section/trem', r'_v2_1\.wav$'),
  'bass_spic':   ('Strings/Solo Contrabass/Spic', r'_v1_rr1\.wav$'),
  'bass_sus':    ('Strings/Solo Contrabass/SusNV', r'_v3_rr1\.wav$'),
  'vln_sus':     ('Strings/Violin Section/susVib', r'_v2\.wav$'),
  'vln_spic':    ('Strings/Violin Section/Spic', r'_v2_rr1\.wav$'),
  'vln_trem':    ('Strings/Violin Section/Trem', r'_v1\.wav$'),
  'vla_spic':    ('Strings/Viola Section/spic', r'_v2_rr1\.wav$'),
  # a second round robin and a soft layer for the short strings, so a repeated note is never the same recording twice
  'cello_spic_b': ('Strings/Cello Section/spic', r'_v2_RR2\.wav$'), 'cello_spic_p': ('Strings/Cello Section/spic', r'_v1_RR1\.wav$'), 'cello_spic_pb': ('Strings/Cello Section/spic', r'_v1_RR2\.wav$'),
  'vln_spic_b':  ('Strings/Violin Section/Spic', r'_v2_rr2\.wav$'), 'vln_spic_p': ('Strings/Violin Section/Spic', r'_v1_rr1\.wav$'), 'vln_spic_pb': ('Strings/Violin Section/Spic', r'_v1_rr2\.wav$'),
  'vla_spic_b':  ('Strings/Viola Section/spic', r'_v2_rr2\.wav$'), 'vla_spic_p': ('Strings/Viola Section/spic', r'_v1_rr1\.wav$'), 'vla_spic_pb': ('Strings/Viola Section/spic', r'_v1_rr2\.wav$'),
  'bass_spic_b': ('Strings/Solo Contrabass/Spic', r'_v1_rr2\.wav$'),
  'cello_pizz_b': ('Strings/Cello Section/pizzT', r'_v2_RR2\.wav$'),
  'horn':        ('Brass/F Horn/sus', r'_v2_1\.wav$'),
  'tbn':         ('Brass/Tenor Trombone/sus', r'_v2_1\.wav$'),
  'tuba':        ('Brass/Tuba/sus', r'_v2_rr1_Mid\.wav$'),
  'tpt':         ('Brass/Trumpet/sus', r'_v3_rr1\.wav$'),
  'timp':        ('Percussion/Timpani', r'_v4_rr1_Sum\.wav$|Timpani1_Hit_v3_rr1'),
  'timp_roll':   ('Percussion/Timpani/Rolls', r'Timpani[135]_Roll_v5'),
  'harp':        ('Strings/Harp', r'\.wav$'),
  'piano':       ('Keys/Upright Piano', r'Player_dyn2_rr1_0(0[048]|1[26]|2[048]|3[26]|4[04])\.wav$'),
  'glock':       ('Percussion/Glock', r'\.wav$'),
  'organ':       ('Keys/Organ/Loud', r'Man3Open_(01|07|13|19|25|31|37|43|49|55|61)\.wav$|Pedal_(01|07|13)\.wav$'),
  'perc':        (None, None),
}
PERC = ['VSCO 1 Percussion/drums/bass/bdrum_fff_1.wav', 'VSCO 1 Percussion/drums/bass/bdrum_f_1.wav', 'VSCO 1 Percussion/drums/bass/bdrum_roll_long1.wav',
  'VSCO 1 Percussion/drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_1.wav', 'VSCO 1 Percussion/drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_f_1.wav',
  'VSCO 1 Percussion/drums/other/ethnic/giant/hand/EthnicLargeHand_hit_ff_1.wav', 'VSCO 1 Percussion/drums/other/ethnic/giant/hand/EthnicLargeHand_hit_mp_1.wav',
  'VSCO 1 Percussion/drums/other/ethnic/giant/sticks/EthnicLargeSticks_hit_fff_1.wav', 'VSCO 1 Percussion/drums/other/ethnic/giant/sticks/EthnicLargeSticks_hit_f_1.wav',
  'VSCO 1 Percussion/drums/tenor/tenor_lower/tenor_fff_1.wav', 'VSCO 1 Percussion/drums/tenor/tenor_lower/tenor_mf_1.wav',
  'VSCO 1 Percussion/drums/snare/drum3_marching/snare3_fff_1.wav', 'VSCO 1 Percussion/drums/snare/drum3_marching/snare3_f_1.wav', 'VSCO 1 Percussion/drums/snare/drum3_marching/snare3_p_1.wav',
  'VSCO 1 Percussion/drums/snare/drum3_marching/snare3_rimshot_ff_1.wav',
  'VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_fff_loose.wav', 'VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_ff_tight.wav',
  'VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll2_cresc.wav', 'VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll4_fff_long.wav',
  'VSCO 1 Percussion/varMetal/Cymbals/susp/susp_FX_scrape_1.wav',
  'VSCO 1 Percussion/varMetal/Gong/gong_hit_ff.wav', 'VSCO 1 Percussion/varMetal/Gong/gong_hit_mp.wav', 'VSCO 1 Percussion/varMetal/Gong/gong_scrape_1.wav',
  'VSCO 1 Percussion/varWood/log_drum/slitdrum0_ff_1.wav']
jobs = []
for k, (folder, rx) in PICK.items():
  if folder is None: jobs += [('perc', p) for p in PERC]; continue
  for p in files:
    if '/' not in p: continue
    d, n = p.rsplit('/', 1)
    if d == folder and re.search(rx, n): jobs.append((k, p))
for k, p in jobs:
  dst = os.path.join(out, k, p.rsplit('/', 1)[1]); os.makedirs(os.path.dirname(dst), exist_ok=True)
  if os.path.exists(dst): continue
  url = 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/' + urllib.parse.quote(p)
  urllib.request.urlretrieve(url, dst)
print(len(jobs), 'files')
