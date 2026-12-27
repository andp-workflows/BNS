# Product code (SKU) and batch: options for Parth

Nothing here is built. The screens only have clearer labels and a suggested batch code.

## Today
```
Bulk batch  AN2-26   (Anantmool, 3 kg, made on, expiry)
   │ Pack into packets
   ├─ Stock batch  AN2-26/AN-25    → product "Anantmool 25 g",  code AN-25
   └─ Stock batch  AN2-26/AN-50    → product "Anantmool 50 g",  code AN-50
```
- **Product = one size.** Name + size + price + code (SKU). The code never changes. "Anantmool" itself is not a record; the sizes belong together because the name is the same.
- **Batch.** Each has its own code, expiry and count, and belongs to one size. One product can have any number of batches.
- So "the SKU stays, the batch changes" is already how the data works. What confused her was the label, and that each size has its own code.

## Her naming
Short name + batch number + year: **AN2-26**, or **RGM 1112-26** for Rose Geranium Moisturizer. One short name per product: 50 to 60 in all.

## Options

| | A. Keep, with one naming rule | B. Add a product family | C. Codes on families, sizes without a code |
|---|---|---|---|
| Idea | Size codes are short name + size: AN-25, AN-50. Batches AN2-26. | New record "Anantmool, short name AN". Sizes and batches belong to it. | The family has the only code (AN). Sizes are just weights under it. |
| Data | No change | One new table, one link on product and on bulk batch | New tables; product, stock, orders, invoices and market lines all point somewhere new |
| Screens | None (labels are done) | Products grouped by family; packing offers the family's sizes without matching names; batch code suggested from the short name | Nearly every screen with a product |
| Migration | None. Codes come right when her product list is loaded | Add families from the names, check 50 to 60 rows by hand. Existing codes stay valid | Rewrites history; needs a freeze and a full re-test |
| Work | 0 | 3 to 4 days | 3 weeks or more |
| Risk | The name must be typed the same for every size | Low, only adds | High |

## Recommendation
**A now, B in January.** A is enough for the 2 January market and needs only her list with short names
(`docs/templates/product-master.xlsx` has the columns). B removes the last thing that can go wrong, names that don't match when packing,
and gives one place for the description, ingredients and shelf life from her list. C gives her nothing that B doesn't.

## To decide together
1. Is the short name on the label **AN**, or **AN-25** for the size? A label with only AN2-26 needs the weight printed next to it.
2. Does the batch number start again every year (AN1-27), or run on?
3. Whose list of short names is final?
