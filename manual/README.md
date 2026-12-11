# CSSPager Manual

CSSPager reads an XML document and a CSS stylesheet. The stylesheet describes how you want selected XML elements to look in the PDF. CSSPager treats element names and attributes as data. It does not assume that a name such as `chapter` or an attribute such as `class` has a particular meaning.

The *CSSPager User Guide* is written using DITA XML and the PDF version is generated using CSSPager itself.

## Requirements to build the PDF

You need to have `typesditac` and `csspager` installed and available in your system's PATH.

``` bash
npm i -g typesditac
```

To install `csspager`, run the following command:

``` bash
npm i -g csspager
```

## Build the PDF

A CSS file and the fonts needed for the manual are available in this folder.

Execute these commands to build `CSSPager.pdf`:

``` bash
typesditac CSSPager.ditamap --merge -o CSSPager_MERGED.xml 
csspager -x CSSPager_MERGED.xml -c stylesheets/ditac.css -p CSSPager.pdf 
rm CSSPager_MERGED.xml
rm -rf img/
```

The *CSS Reference* is a separate PDF with the reference tables of the guide. Execute these commands to build `CSSReference.pdf`:

``` bash
typesditac CSSReference.ditamap --merge -o CSSReference_MERGED.xml 
csspager -x CSSReference_MERGED.xml -c stylesheets/ditac.css -p CSSReference.pdf 
rm CSSReference_MERGED.xml
rm -rf img/
```
