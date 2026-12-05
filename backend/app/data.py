"""Realistic sample factory used for the MVP demonstration.

The data is intentionally rich enough that the new objective is meaningful:
sewing capacity is the main machine bottleneck, several resources can enter
their security reserve, workers have different capacities and costs, and some
tasks are much harder than the junior workers' experience levels.

Each order asks for one clothing type, so the model's y[o,c] reduces to y[o]
for this sample data (documented as an explicit MVP assumption).
"""

from copy import deepcopy


SAMPLE_FACTORY: dict = {
    "parameters": {
        "horizon_days": 10,
        # 16 half-hour slots per working day => 8 working hours max per day.
        "slots_per_day": 16,
        "slot_hours": 0.5,
        "algorithm": "Slime Mould Algorithm (SMA)",
    },
    "weights": {
        "alpha": 1.0,      # experience gap penalty per slot per point of gap
        "beta": 18.0,      # overtime charge per overtime hour
        "mu": 50.0,        # production reward per unit
        "eta_L": 4000.0,   # load-equity weight
        "eta_P": 5000.0,   # production-equity weight
        "gamma": 600.0,    # security-stock weight
    },
    "workers": [
        {"id": "w01", "name": "Aicha Benali", "role": "Senior cutter", "experience": 5, "max_hours_per_day": 6, "hourly_cost": 23.0},
        {"id": "w02", "name": "Karim Haddad", "role": "Sewing specialist", "experience": 4, "max_hours_per_day": 7, "hourly_cost": 20.0},
        {"id": "w03", "name": "Salima Mansouri", "role": "Senior seamstress", "experience": 5, "max_hours_per_day": 6, "hourly_cost": 24.0},
        {"id": "w04", "name": "Youssef Boudiaf", "role": "Multi-skill operator", "experience": 3, "max_hours_per_day": 7, "hourly_cost": 17.0},
        {"id": "w05", "name": "Nadia Cherif", "role": "Finishing specialist", "experience": 4, "max_hours_per_day": 5, "hourly_cost": 19.0},
        {"id": "w06", "name": "Omar Belkacem", "role": "Print operator", "experience": 2, "max_hours_per_day": 6, "hourly_cost": 15.0},
        {"id": "w07", "name": "Lina Saadi", "role": "Packing operator", "experience": 3, "max_hours_per_day": 6, "hourly_cost": 14.0},
        {"id": "w08", "name": "Rachid Khelifi", "role": "Sewing operator", "experience": 4, "max_hours_per_day": 7, "hourly_cost": 19.0},
        {"id": "w09", "name": "Meriem Ziani", "role": "Quality & finishing", "experience": 5, "max_hours_per_day": 5, "hourly_cost": 22.0},
        {"id": "w10", "name": "Samir Toumi", "role": "Junior operator", "experience": 1, "max_hours_per_day": 5, "hourly_cost": 12.0},
    ],
    "machines": [
        {"id": "m01", "name": "Cutting table CT-01", "kind": "Cutting", "operations": ["cutting"], "hours_per_day": 8},
        {"id": "m02", "name": "Cutting table CT-02", "kind": "Cutting", "operations": ["cutting"], "hours_per_day": 8},
        {"id": "m03", "name": "Sewing line SL-01", "kind": "Sewing", "operations": ["sewing"], "hours_per_day": 8},
        {"id": "m04", "name": "Sewing line SL-02", "kind": "Sewing", "operations": ["sewing"], "hours_per_day": 8},
        {"id": "m05", "name": "Sewing line SL-03", "kind": "Sewing", "operations": ["sewing"], "hours_per_day": 8},
        {"id": "m06", "name": "Sewing line SL-04", "kind": "Sewing", "operations": ["sewing"], "hours_per_day": 8},
        {"id": "m07", "name": "Print station PR-01", "kind": "Printing", "operations": ["printing"], "hours_per_day": 8},
        {"id": "m08", "name": "Print station PR-02", "kind": "Printing", "operations": ["printing"], "hours_per_day": 8},
        {"id": "m09", "name": "Industrial washer WS-01", "kind": "Washing", "operations": ["washing"], "hours_per_day": 8},
        {"id": "m10", "name": "Finishing table FT-01", "kind": "Finishing", "operations": ["finishing"], "hours_per_day": 8},
        {"id": "m11", "name": "Finishing table FT-02", "kind": "Finishing", "operations": ["finishing"], "hours_per_day": 8},
        {"id": "m12", "name": "Packing station PK-01", "kind": "Packing", "operations": ["packing"], "hours_per_day": 8},
    ],
    "resources": [
        {"id": "r_cotton", "name": "Cotton fabric", "unit": "m", "available": 900, "security_ratio": 0.15},
        {"id": "r_denim", "name": "Denim fabric", "unit": "m", "available": 350, "security_ratio": 0.15},
        {"id": "r_fleece", "name": "Fleece fabric", "unit": "m", "available": 250, "security_ratio": 0.15},
        {"id": "r_thread", "name": "Polyester thread", "unit": "kg", "available": 65, "security_ratio": 0.25},
        {"id": "r_ink", "name": "Textile ink", "unit": "L", "available": 14, "security_ratio": 0.30},
        {"id": "r_buttons", "name": "Metal buttons", "unit": "pcs", "available": 1700, "security_ratio": 0.20},
        {"id": "r_zippers", "name": "Zippers", "unit": "pcs", "available": 420, "security_ratio": 0.25},
        {"id": "r_polybags", "name": "Polybags", "unit": "pcs", "available": 1200, "security_ratio": 0.10},
        {"id": "r_labels", "name": "Brand labels", "unit": "pcs", "available": 1000, "security_ratio": 0.20},
        {"id": "r_dye", "name": "Denim dye", "unit": "L", "available": 120, "security_ratio": 0.10},
    ],
    "clothing_types": [
        {"id": "c_tshirt", "name": "Classic T-Shirt", "description": "Lightweight cotton jersey, printed chest logo."},
        {"id": "c_denim", "name": "Denim Jacket", "description": "Heavy denim jacket with buttons, zipper and washing stage."},
        {"id": "c_hoodie", "name": "Fleece Hoodie", "description": "Brushed fleece hoodie with printed graphic and zipper."},
    ],
    "tasks": [
        # Classic T-Shirt
        {"id": "t_ts_cut", "clothing_type_id": "c_tshirt", "name": "Cut cotton panels", "operation": "cutting", "duration_hours_per_unit": 0.08, "difficulty": 2,
         "resources": {"r_cotton": 0.9, "r_thread": 0.01}},
        {"id": "t_ts_sew", "clothing_type_id": "c_tshirt", "name": "Sew & label body", "operation": "sewing", "duration_hours_per_unit": 0.22, "difficulty": 3,
         "resources": {"r_thread": 0.04, "r_labels": 1}},
        {"id": "t_ts_print", "clothing_type_id": "c_tshirt", "name": "Screen-print logo", "operation": "printing", "duration_hours_per_unit": 0.10, "difficulty": 2,
         "resources": {"r_ink": 0.015}},
        {"id": "t_ts_finish", "clothing_type_id": "c_tshirt", "name": "Press & inspect", "operation": "finishing", "duration_hours_per_unit": 0.08, "difficulty": 1,
         "resources": {}},
        {"id": "t_ts_pack", "clothing_type_id": "c_tshirt", "name": "Fold & polybag", "operation": "packing", "duration_hours_per_unit": 0.04, "difficulty": 1,
         "resources": {"r_polybags": 1}},
        # Denim Jacket
        {"id": "t_dj_cut", "clothing_type_id": "c_denim", "name": "Cut denim panels", "operation": "cutting", "duration_hours_per_unit": 0.18, "difficulty": 3,
         "resources": {"r_denim": 1.5, "r_thread": 0.015}},
        {"id": "t_dj_sew", "clothing_type_id": "c_denim", "name": "Assemble jacket", "operation": "sewing", "duration_hours_per_unit": 0.55, "difficulty": 5,
         "resources": {"r_thread": 0.095, "r_buttons": 8, "r_zippers": 1}},
        {"id": "t_dj_wash", "clothing_type_id": "c_denim", "name": "Stone-wash", "operation": "washing", "duration_hours_per_unit": 0.17, "difficulty": 2,
         "resources": {"r_dye": 0.06}},
        {"id": "t_dj_finish", "clothing_type_id": "c_denim", "name": "Finish & label", "operation": "finishing", "duration_hours_per_unit": 0.20, "difficulty": 3,
         "resources": {"r_labels": 1}},
        {"id": "t_dj_pack", "clothing_type_id": "c_denim", "name": "Pack jacket", "operation": "packing", "duration_hours_per_unit": 0.07, "difficulty": 1,
         "resources": {"r_polybags": 1}},
        # Fleece Hoodie
        {"id": "t_hd_cut", "clothing_type_id": "c_hoodie", "name": "Cut fleece panels", "operation": "cutting", "duration_hours_per_unit": 0.12, "difficulty": 2,
         "resources": {"r_fleece": 1.1, "r_thread": 0.012}},
        {"id": "t_hd_sew", "clothing_type_id": "c_hoodie", "name": "Assemble hoodie", "operation": "sewing", "duration_hours_per_unit": 0.41, "difficulty": 4,
         "resources": {"r_thread": 0.068, "r_zippers": 1}},
        {"id": "t_hd_print", "clothing_type_id": "c_hoodie", "name": "Print chest graphic", "operation": "printing", "duration_hours_per_unit": 0.12, "difficulty": 2,
         "resources": {"r_ink": 0.03}},
        {"id": "t_hd_finish", "clothing_type_id": "c_hoodie", "name": "Steam & inspect", "operation": "finishing", "duration_hours_per_unit": 0.10, "difficulty": 2,
         "resources": {"r_labels": 1}},
        {"id": "t_hd_pack", "clothing_type_id": "c_hoodie", "name": "Fold & bag hoodie", "operation": "packing", "duration_hours_per_unit": 0.05, "difficulty": 1,
         "resources": {"r_polybags": 1}},
    ],
    "orders": [
        {"id": "o01", "reference": "ORD-1001", "customer": "RetailCo", "clothing_type_id": "c_tshirt", "quantity": 400, "due_day": 8, "status": "open"},
        {"id": "o02", "reference": "ORD-1002", "customer": "UrbanWear", "clothing_type_id": "c_denim", "quantity": 160, "due_day": 10, "status": "open"},
        {"id": "o03", "reference": "ORD-1003", "customer": "NordFit", "clothing_type_id": "c_hoodie", "quantity": 240, "due_day": 9, "status": "open"},
        {"id": "o04", "reference": "ORD-1004", "customer": "EventPro", "clothing_type_id": "c_tshirt", "quantity": 300, "due_day": 6, "status": "open"},
        {"id": "o05", "reference": "ORD-1005", "customer": "Atelier Denim", "clothing_type_id": "c_denim", "quantity": 100, "due_day": 10, "status": "open"},
    ],
}


def create_sample_factory() -> dict:
    """Return a deep copy so API mutations never touch the template."""
    return deepcopy(SAMPLE_FACTORY)
