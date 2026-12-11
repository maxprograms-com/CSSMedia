typesditac CSSPager.ditamap --merge -o CSSPager_MERGED.xml 
csspager -x CSSPager_MERGED.xml -c stylesheets/ditac.css -p CSSPager.pdf -l
rm CSSPager_MERGED.xml
rm -rf img/

typesditac CSSReference.ditamap --merge -o CSSReference_MERGED.xml 
csspager -x CSSReference_MERGED.xml -c stylesheets/ditac.css -p CSSReference.pdf -l
rm CSSReference_MERGED.xml
rm -rf img/

# rm -rf out
#  ../../ditac/bin/ditac -p mathjax yes -f webhelp5 ./out/csspager.html ./CSSPager.ditamap
