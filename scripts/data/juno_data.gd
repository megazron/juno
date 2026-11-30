## Loads the exported game tables (data/json/DT_*.json) into typed rows (JunoTypes.Row*).
## The JSON is generated from the web game's sources and never edited by hand.
class_name JunoData
extends RefCounted

const DIR := "res://data/json/"

var tables: Dictionary = {}   # table name -> Array of typed rows
var errors: PackedStringArray = []

static func load_all() -> JunoData:
	var d := JunoData.new()
	for t in JunoTypes.TABLES:
		d.tables[t] = d._load_table(t)
	return d

func _load_table(t: String) -> Array:
	var path := DIR + t + ".json"
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		errors.append("cannot open " + path)
		return []
	var parsed = JSON.parse_string(f.get_as_text())
	if typeof(parsed) != TYPE_ARRAY:
		errors.append(path + " is not a JSON array")
		return []
	var cls: GDScript = JunoTypes.row_class(t)
	var out: Array = []
	for row in parsed:
		if typeof(row) != TYPE_DICTIONARY:
			errors.append(path + ": a row is not an object")
			continue
		out.append(cls.from_dict(row))
	return out

func rows(t: String) -> Array:
	return tables.get(t, [])

func by_name(t: String) -> Dictionary:
	var m := {}
	for r in rows(t):
		m[r.name] = r
	return m

func powers() -> Array: return rows("DT_Powers")
func forms() -> Array: return rows("DT_Forms")
func moves() -> Array: return rows("DT_Moves")
func hits() -> Array: return rows("DT_Hits")

func powers_of(form: String) -> Array:
	return powers().filter(func(p): return p.form == form)

func power(form: String, slot: String) -> JunoTypes.RowPowers:
	for p in powers():
		if p.form == form and p.slot == slot:
			return p
	return null
