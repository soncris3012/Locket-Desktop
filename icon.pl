use strict;
my $chunks='';
for my $pair (qw(icp4:16 icp5:32 ic07:128 ic08:256 ic09:512 ic10:1024)) {
 my ($type,$size)=split /:/,$pair;
 my $file=$size==1024?'Icon.png':"Icon.iconset/icon_${size}x${size}.png";
 open my $fd,'<',$file or die $!;
 local $/;
 my $data=<$fd>;
 $chunks.=$type.pack('N',8+length($data)).$data;
}
print 'icns',pack('N',8+length($chunks)),$chunks;
