local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local SoundService = game:GetService("SoundService")
local Debris = game:GetService("Debris")
local shared = game:GetService("ReplicatedStorage"):WaitForChild("PotDuck")
local Rules, Art, levels = require(shared:WaitForChild("Rules")), require(shared:WaitForChild("Artwork")), require(shared:WaitForChild("Levels"))
local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local scale, pos = UDim2.fromScale, UDim2.fromOffset
local color = Color3.fromHex
local thai = string.sub(string.lower(player.LocaleId),1,2)=="th"
local function tr(th,en) return thai and th or en end
local ink,cream,gold = "124D49","FFF7DB","FFC44B"
local function item(kind,parent,properties)
    local obj=Instance.new(kind)
    for k,v in pairs(properties or {}) do obj[k]=v end
    obj.Parent=parent
    return obj
end
local function frame(parent,name,x,y,w,h,fill,z)
    return item("Frame",parent,{Name=name,Position=pos(x,y),Size=pos(w,h),BackgroundTransparency=fill and 0 or 1,
        BorderSizePixel=0,BackgroundColor3=color(fill or "FFFFFF"),ZIndex=z or 1})
end
local function round(obj,r) item("UICorner",obj,{CornerRadius=UDim.new(0,r)}) end
local function stroke(obj,c,w,a) return item("UIStroke",obj,{Color=color(c),Thickness=w,Transparency=a or 0,ApplyStrokeMode=Enum.ApplyStrokeMode.Border}) end
local function gradient(obj,a,b) item("UIGradient",obj,{Rotation=90,Color=ColorSequence.new(color(a),color(b))}) end
local function label(parent,name,words,x,y,w,h,size,fill,z,font)
    return item("TextLabel",parent,{Name=name,Text=words,Position=pos(x,y),Size=pos(w,h),TextSize=size,
        Font=font or Enum.Font.GothamBold,TextColor3=color(fill or ink),BackgroundTransparency=1,TextWrapped=true,ZIndex=z or 2})
end
local function outline(labelObj,c,a)
    labelObj.TextStrokeColor3=color(c)
    labelObj.TextStrokeTransparency=a
end
local function button(parent,name,words,x,y,w,h,action,primary)
    local base=frame(parent,name,x,y+3,w,h,primary and "996429" or "43847B",8)
    round(base,h/2)
    local hit=item("TextButton",base,{Name="Action",Position=pos(0,-3),Size=scale(1,1),Text=words,TextSize=h>50 and 23 or 18,
        Font=Enum.Font.GothamBold,TextColor3=color(primary and "613711" or ink),BackgroundColor3=Color3.new(1,1,1),
        AutoButtonColor=true,BorderSizePixel=0})
    round(hit,h/2)
    gradient(hit,primary and "FFEF9A" or "FFFFEE",primary and "FFAD35" or "CEEDCB")
    stroke(hit,primary and "FFF3A9" or "96CDB3",2)
    hit.Activated:Connect(action)
    return hit
end
local function tween(obj,seconds,properties,style,direction)
    local motion=TweenService:Create(obj,TweenInfo.new(seconds,style or Enum.EasingStyle.Quad,direction or Enum.EasingDirection.Out),properties)
    motion:Play()
    return motion
end
local function picture(parent,name,x,y,w,h,z)
    local holder=frame(parent,name,x,y,w,h,nil,z)
    Art.draw(holder,name)
    return holder
end

playerGui.ScreenOrientation=Enum.ScreenOrientation.Portrait
local backGui=item("ScreenGui",playerGui,{Name="PondScenery",ResetOnSpawn=false,DisplayOrder=9,ScreenInsets=Enum.ScreenInsets.None})
local water=frame(backGui,"Water",0,0,1,1,"418F8B")
water.Size=scale(1,1)
local scenery
local gui=item("ScreenGui",playerGui,{Name="PotDuckPond",ResetOnSpawn=false,DisplayOrder=10,
    ScreenInsets=Enum.ScreenInsets.CoreUISafeInsets,ZIndexBehavior=Enum.ZIndexBehavior.Sibling})
local outer=frame(gui,"PlayArea",0,0,1,1,nil)
outer.Size=scale(1,1)
local stage=frame(outer,"Pond",0,0,400,720,nil)
stage.AnchorPoint=Vector2.new(.5,.5)
stage.Position=scale(.5,.5)
local fit=item("UIScale",stage)
local scene
local original={}
local positions={Menu={14,12},Level={0,62},Remaining={90,119},Hearts={1,176},Stars={125,176},
    Hint={13,225,226,74},Restart={94,357},Nest={526,220}}
local function resize()
    local size=outer.AbsoluteSize
    local wide=size.X>size.Y and scene and scene.Name~="Welcome"
    local width,height=wide and 760 or 400,wide and 440 or 720
    fit.Scale=math.max(.01,math.min(size.X/width,size.Y/height))
    stage.Size=pos(width,height)
    if not scene then return end
    scene.Size=pos(width,height)
    for name,rect in pairs(positions) do
        local obj=scene:FindFirstChild(name)
        if obj then
            local saved=original[obj]
            if not saved then
                saved={obj.Position,obj.Size}
                original[obj]=saved
            end
            if wide then
                if name=="Nest" then
                    obj.Position=pos(rect[1]-obj.Size.X.Offset/2,rect[2]-obj.Size.Y.Offset/2)
                else
                    obj.Position=pos(rect[1],rect[2])
                    if rect[3] then obj.Size=pos(rect[3],rect[4]) end
                end
            else
                obj.Position,obj.Size=saved[1],saved[2]
            end
        end
    end
    local dialog=scene:FindFirstChild("Dialog")
    if dialog then
        local dialogScale=dialog:FindFirstChildOfClass("UIScale")
        dialogScale.Scale=math.min(width/400,height/720)
    end
end
outer:GetPropertyChangedSignal("AbsoluteSize"):Connect(resize)
local function screen(name)
    if scene then scene:Destroy() end
    if scenery then scenery:Destroy() end
    scenery=Art.draw(water,name=="Welcome" and "Welcome" or "Lotus")
    scenery.ScaleType=Enum.ScaleType.Crop
    original={}
    scene=frame(stage,name,0,0,400,720,nil)
    resize()
    return scene
end
local music=item("Sound",SoundService,{Name="PondHop",SoundId="rbxassetid://96743404431614",Looped=true,Volume=.19})
local exitSounds={
    Roll=item("Sound",SoundService,{Name="RollSplash",SoundId="rbxassetid://117685363522377",Volume=.63}),
    Fire=item("Sound",SoundService,{Name="FlameRush",SoundId="rbxassetid://118513243598078",Volume=.61}),
    Rocket=item("Sound",SoundService,{Name="RocketFlyby",SoundId="rbxassetid://77571614486110",Volume=.59}),
}
local muted=false
local function playMusic()
    if not muted and not music.IsPlaying then music:Play() end
end
local function quack(pitch)
    if muted then return end
    local sound=item("Sound",SoundService,{Name="DuckCall",SoundId="rbxassetid://127716723704499",Volume=.35,PlaybackSpeed=pitch})
    sound:Play()
    Debris:AddItem(sound,2)
end
local function ping(pitch,volume)
    if muted then return end
    local sound=item("Sound",SoundService,{SoundId="rbxasset://sounds/electronicpingshort.wav",PlaybackSpeed=pitch,Volume=volume or .18})
    sound:Play()
    Debris:AddItem(sound,2)
end
local function bubble(parent,x,y,r,fill,z)
    local b=frame(parent,"Splash",x,y,r,r,fill,z)
    b.AnchorPoint=Vector2.new(.5,.5)
    round(b,r)
    return b
end
local function ripple(parent,x,y)
    local ring=bubble(parent,x,y,15,nil,7)
    local edge=stroke(ring,"EEFFF0",2,.1)
    tween(ring,.43,{Size=pos(57,34)})
    tween(edge,.43,{Transparency=1})
    Debris:AddItem(ring,.46)
end
local function confetti(parent)
    local colors={"FFCD59","FF857D","AFF0CD","64CEFA","FFF7CA"}
    for i=1,42 do
        local x=(i*67)%400
        local fleck=frame(parent,"Confetti",x,-(i*23)%145-145,4+i%5,7+i%9,colors[i%#colors+1],8)
        round(fleck,2)
        fleck.Rotation=i*17
        tween(fleck,1.35+(i%7)*.15,{Position=pos(x+math.sin(i)*58,735),Rotation=i*17+210},Enum.EasingStyle.Quad,Enum.EasingDirection.In)
        Debris:AddItem(fleck,2.6)
    end
end

local remote=shared:WaitForChild("PondAction")
local token,paid,working
local function request(...)
    local ok,result=pcall(remote.InvokeServer,remote,...)
    return ok and result
end
local function coins() return player:GetAttribute("PondCoins") or 0 end
local index=1
local state,history,board,hearts,stars,remaining,message,modal
local visuals={}
local locked=true
local clock=0
local best={}
local start,home,openMenu,finish
local function currentStars(i)
    return math.max(best[i] or 0,player:GetAttribute("PondStars"..i) or 0)
end
local function nextIndex()
    for i=1,#levels do if currentStars(i)==0 then return i end end
    return 1
end
local function status()
    hearts.Text=string.rep("♥ ",state.hearts)..string.rep("♡ ",(paid and 4 or 3)-state.hearts)
    local rating=state.hearts==3 and 3 or (state.hearts>0 and 2 or 0)
    stars.Text=string.rep("★",rating)..string.rep("☆",3-rating)
    remaining.Text=tostring(state.left)
end
local function overlay()
    if modal then modal:Destroy() end
    modal=frame(scene,"Dialog",0,0,400,720,"102C35",15)
    modal.AnchorPoint=Vector2.new(.5,.5)
    modal.Position=scale(.5,.5)
    item("UIScale",modal)
    resize()
    modal.Active=true
    modal.BackgroundTransparency=.13
    return modal
end
local function card(parent,y,h)
    local box=frame(parent,"Card",25,y,350,h,"FFFAE3",2)
    round(box,26)
    stroke(box,"F6D18A",2)
    return box
end

function home()
    music:Stop()
    locked=true
    board=nil
    modal=nil
    local s=screen("Welcome")
    local title=label(s,"Title","Pot Duck",10,26,380,81,64,"FFDC82",3,Enum.Font.SourceSansBold)
    outline(title,"634123",.03)
    local subtitle=label(s,"Subtitle",tr("เป็ดหัวหม้อ","The Pot-Headed Duck"),10,108,380,45,30,"FFF6D1",3)
    outline(subtitle,"235443",.15)
    local enter
    enter=button(s,"Enter",tr("เริ่มเล่น","Play"),73,611,254,58,function()
        if working then return end
        working=true
        enter.Text=tr("กำลังโหลด…","Loading…")
        local ready=request("load")
        working=false
        if ready then start(nextIndex()) end
        if s.Parent then enter.Text=tr("ลองอีกครั้ง","Try again") end
    end,true)
end
function openMenu()
    if locked or modal then return end
    locked=true
    local panel=card(overlay(),192,335)
    label(panel,"Heading",tr("พักที่ริมบ่อ","Pond break"),0,24,350,43,28)
    button(panel,"Resume",tr("เล่นต่อ","Resume"),52,90,246,48,function()
        modal:Destroy(); modal=nil; locked=false; clock=os.clock()
    end,true)
    local audioButton
    local function soundText()
        return muted and tr("เสียง: ปิด","Sound: off") or tr("เสียง: เปิด","Sound: on")
    end
    audioButton=button(panel,"Audio",soundText(),52,153,246,46,function()
        muted=not muted
        if muted then
            music:Stop()
            for _,sound in pairs(exitSounds) do sound:Stop() end
        else
            playMusic()
        end
        audioButton.Text=soundText()
    end,false)
    button(panel,"Home",tr("กลับหน้าแรก","Home"),52,224,246,46,home,false)
end
function finish(won)
    locked=true
    local panel=overlay()
    if won then
        local rating=Rules.stars(state)
        local first=currentStars(index)==0
        local saved=request("finish",index,token,history)
        if saved then best[index]=math.max(currentStars(index),rating) end
        local mascot=picture(panel,"Celebration",79,105,242,242,3)
        local bob=item("UIScale",mascot)
        tween(bob,.45,{Scale=1.055},Enum.EasingStyle.Back)
        local headline=label(panel,"Heading",tr("ผ่านด่าน ","Pond cleared  ")..index,0,360,400,55,34,"FFF5CA",5)
        outline(headline,"294641",.25)
        label(panel,"Stars",string.rep("★",rating)..string.rep("☆",3-rating),0,416,400,62,47,gold,5)
        local reward=label(panel,"Reward","",10,479,380,40,19,"FFF5CA",5)
        local function feedback()
            reward.Text=saved and ((first and ("+"..Rules.clearCoins.."  ") or "")..tr("เหรียญสะสม ","Coins  ")..coins()) or tr("บันทึกไม่สำเร็จ กดเพื่อลองอีกครั้ง","Save failed. Tap below to retry")
        end
        feedback()
        local last=index==#levels
        button(panel,"Continue",last and tr("กลับหน้าแรก","Back to pond") or tr("ด่านต่อไป","Next pond"),65,523,270,55,function()
            if working then return end
            if not saved then
                working=true
                saved=request("finish",index,token,history)
                working=false
                feedback()
                if not saved then return end
                best[index]=math.max(currentStars(index),rating)
            end
            if last then home() else start(index+1) end
        end,true)
        confetti(panel)
        for n=1,3 do task.delay(n*.09,function() if scene and panel.Parent then ping(1+n*.21,.20) end end) end
    else
        local box=card(panel,195,324)
        label(box,"Title",tr("หัวใจหมดแล้ว","Out of hearts"),5,18,340,52,29)
        local wallet=label(box,"Balance",tr("เหรียญสะสม ","Coins  ")..coins(),5,76,340,40,21,"88601F")
        if not paid then
            local cost=Rules.heartCost
            local buy=button(box,"Heart",tr("ต่อรอบนี้ +1 ♥  ·  ","Continue +1 ♥  ·  ")..cost..tr(" เหรียญ"," coins"),30,134,290,52,function()
                if working then return end
                working=true
                local ok=request("buy",index,token,history)
                working=false
                if not ok then
                    wallet.Text=coins()<cost and tr("เหรียญไม่พอ","More coins needed") or tr("ลองอีกครั้ง","Please try again")
                    return
                end
                paid=true
                state.hearts=1
                modal:Destroy()
                modal=nil
                locked=false
                clock=os.clock()
                status()
            end,true)
            buy.AutoButtonColor=coins()>=cost
        else
            label(box,"Used",tr("ใช้หัวใจดวงที่ 4 แล้ว","Fourth heart used"),10,135,330,50,22,"BC5360")
        end
        button(box,"Retry",tr("เริ่มรอบใหม่ฟรี","Restart for free"),30,219,290,52,function() if not working then start(index) end end,false)
    end
end

local function nudge(holder,d)
    local original=holder.Position
    tween(holder,.09,{Position=original+pos(d[1]*8,d[2]*8)})
    task.delay(.10,function() if holder.Parent then tween(holder,.15,{Position=original}) end end)
end
local exitSheet="rbxassetid://89828059796965"
local rects={
    Jet={4,70,248,112}, Fire={264,61,240,135}, Wake={520,18,238,208},
    Splash={777,78,238,109}, Rocket={8,310,240,146}, Ember={308,268,154,228},
}
task.spawn(function()
    pcall(function() game:GetService("ContentProvider"):PreloadAsync({exitSheet,exitSounds.Roll,exitSounds.Fire,exitSounds.Rocket}) end)
end)
local function fx(parent,name,x,y,w,h,angle,z)
    local r=rects[name]
    return item("ImageLabel",parent,{Name=name,AnchorPoint=Vector2.new(.5,.5),
        Position=pos(x,y),Size=pos(w,h),Rotation=angle,ZIndex=z,BackgroundTransparency=1,
        Image=exitSheet,ImageRectOffset=Vector2.new(r[1],r[2]),ImageRectSize=Vector2.new(r[3],r[4])})
end

-- One of each per four exits, with no immediate repeat at the boundary.
local exits={}
local previousExit
local function nextExit()
    if #exits==0 then
        exits={"Swim","Roll","Fire","Rocket"}
        for i=#exits,2,-1 do
            local j=math.random(i)
            exits[i],exits[j]=exits[j],exits[i]
        end
        if exits[4]==previousExit then exits[1],exits[4]=exits[4],exits[1] end
    end
    previousExit=table.remove(exits)
    return previousExit
end

local function waterContact(owner,x,y,size,angle,strong)
    local spray=fx(owner,"Splash",x,y,size*.49,size*.29,0,4)
    tween(spray,.46,{Size=pos(size*(strong and 1.42 or 1.10),size*.63),ImageTransparency=1})
    Debris:AddItem(spray,.48)
    local wave=fx(owner,"Wake",x,y,size*.62,size*.36,angle,3)
    tween(wave,.58,{Size=pos(size*1.40,size*(strong and .99 or .78)),ImageTransparency=1})
    Debris:AddItem(wave,.60)
end

local function scatterEmber(owner,x,y,size,n,dx,dy)
    local side=n%2==0 and 1 or -1
    local spread=side*size*(.15+(n%3)*.10)
    local s=size*(.32+.08*(n%3))
    local fire=fx(owner,"Ember",x,y,s*.72,s,side*24,6)
    tween(fire,.52,{Position=pos(x+dy*spread-dx*size*.2,y-dx*spread-dy*size*.2-size*.18),
        Size=pos(s*.26,s*.43),Rotation=side*56,ImageTransparency=1})
    Debris:AddItem(fire,.55)
end

local function animateExit(record,dir,destination,quackPitch)
    local style=nextExit()
    if not muted then
        local sound=exitSounds[style]
        if sound then
            sound:Stop()
            sound:Play()
        else
            quack(quackPitch)
        end
    end
    local run,body=record.outer,record.body
    local owner=run.Parent
    local size=run.Size.X.Offset
    local dx,dy=dir[1],dir[2]
    local angle=dx==1 and 0 or dx==-1 and 180 or dy==1 and 90 or -90
    local cx=size*.5
    local duration=.54
    if style=="Rocket" or style=="Fire" then
        local jet=style=="Rocket"
        duration=jet and .78 or .96
        local tailLength=jet and math.max(113,size*3.15) or math.max(51,size*1.37)
        local socket=jet and size*.66 or size*.30
        local offset=socket+tailLength*.49
        local tail=fx(run,jet and "Jet" or "Fire",cx-dx*offset,cx-dy*offset,tailLength,
            size*(jet and .65 or .54),angle,1)
        if jet then
            fx(run,"Rocket",cx,cx,size*1.77,size*.96,angle,2)
        end
        tween(tail,.18,{Size=pos(tailLength*1.12,size*(jet and .91 or .71))},
            Enum.EasingStyle.Sine,Enum.EasingDirection.Out)
    elseif style=="Roll" then
        duration=1.00
        -- The duck rolls around its own center while its shadow follows the water.
        local shadow=bubble(run,cx,size*.77,size*.67,"246B70",1)
        shadow.Name="RollShadow"
        shadow.Size=pos(size*.68,size*.18)
        shadow.BackgroundTransparency=.62
        local w,h=body.Size.X.Offset,body.Size.Y.Offset
        local angleAtStart=body.Rotation
        if dx~=0 then
            tween(body,duration,{Rotation=angleAtStart+dx*720},Enum.EasingStyle.Quad,Enum.EasingDirection.In)
        end
        local sprite=body:FindFirstChild(body.Name)
        local origin=sprite and sprite.ImageRectOffset
        local extent=sprite and sprite.ImageRectSize
        for n=0,3 do
            task.delay(n*.22,function()
                if not body.Parent then return end
                tween(body,.10,{Position=pos(cx,cx-size*.16),
                    Size=pos(w*.94,h*(dy~=0 and .22 or 1.04))})
            end)
            task.delay(n*.22+.10,function()
                if not body.Parent then return end
                if dy~=0 and sprite then
                    -- Turn the duck end over end as it moves toward or away from the player.
                    local inverted=n%2==0
                    sprite.ImageRectOffset=inverted and Vector2.new(origin.X,origin.Y+extent.Y) or origin
                    sprite.ImageRectSize=inverted and Vector2.new(extent.X,-extent.Y) or extent
                end
                tween(body,.10,{Position=pos(cx,cx+size*.035),Size=pos(w*1.08,h*.88)})
            end)
        end
    end

    tween(run,duration,{Position=destination},Enum.EasingStyle.Quad,Enum.EasingDirection.In)
    if style=="Roll" or style=="Fire" then
        -- Invert Quad-In to leave prints at even distances, also on low-FPS phones.
        local endX,endY=destination.X.Offset,destination.Y.Offset
        local deltaX,deltaY=endX-record.x,endY-record.y
        local distance=math.abs(deltaX)+math.abs(deltaY)
        for n=0,8 do
            local fraction=math.min(.96,n*size*.61/distance)
            local x=record.x+deltaX*fraction
            local y=record.y+deltaY*fraction+size*.17
            task.delay(math.sqrt(fraction)*duration,function()
                if not owner.Parent or not run.Parent then return end
                if n%2==0 then waterContact(owner,x,y,size,angle,style=="Roll") end
                if style=="Fire" then scatterEmber(owner,x,y,size,n,dx,dy) end
            end)
        end
    end
    Debris:AddItem(run,duration+.05)
    return duration
end
local function tapped(id)
    if locked or modal or not state.live[id] then return end
    local record=visuals[id]
    if record.busy then return end
    clock=os.clock()
    local duck=state.level.ducks[id]
    if Rules.isEgg(state,id) then
        message.Text=tr("เปิดช่องรอบไข่เพื่อให้ฟัก","Clear the cells around the egg")
        return
    end
    local d=Rules.directions[Rules.exitDir(duck)]
    local result=Rules.tap(state,id)
    if result=="ignore" then return end
    table.insert(history,id)
    status()
    local owner=board
    ripple(owner,record.x,record.y)
    if result=="wake" then
        record.badge.Visible=false
        message.Text=tr("เป็ดตื่นแล้ว","The duck is awake")
        quack(1.18)
        return
    end
    if duck.stubborn then record.body.Rotation=d[3];record.badge.Visible=false end
    if result=="blocked" or result=="lost" then
        record.busy=true
        ping(.58,.18)
        nudge(record.outer,d)
        task.delay(.28,function() record.busy=false end)
        message.Text=duck.mascot and tr("ให้ลูกเป็ดออกก่อนนะ","Let the ducklings out first") or tr("มีตัวขวางทางอยู่","That path is blocked")
        if result=="lost" then
            locked=true
            task.delay(.30,function() if board==owner then finish(false) end end)
        end
        return
    end
    if duck.key then
        local latch=owner:FindFirstChild("Lock"..duck.key)
        if latch then latch:Destroy() end
    end
    for eggId,visual in ipairs(visuals) do
        if visual.eggShell and visual.eggShell.Visible and not Rules.isEgg(state,eggId) then
            visual.eggShell.Visible=false
            visual.body.Visible=true
        end
    end
    record.outer.ZIndex=8
    record.hit.Visible=false
    local run=record.outer
    local dst=run.Position+pos(d[1]*500,d[2]*560)
    local won=result=="won"
    if won then
        locked=true
        message.Text=tr("เป็ดหัวหม้อออกตัว!","Go, Pot Duck!")
        local finger=label(owner,"Flick",tr("ดีด!","Flick!"),record.x-47,record.y-58,60,40,22,"FFCF86",10)
        outline(finger,"8A522A",.12)
        tween(finger,.20,{Position=pos(record.x-22,record.y-30),Rotation=-18},Enum.EasingStyle.Back)
        Debris:AddItem(finger,.23)
    else
        message.Text=state.left==0 and tr("แตะเป็ดหัวหม้อเป็นตัวสุดท้าย!","Tap Pot Duck to finish!") or tr("แตะเป็ดที่ทางข้างหน้าว่าง","Tap a duck with a clear path")
    end
    task.delay(won and .22 or 0,function()
        if not run.Parent then return end
        local travelTime=animateExit(record,d,dst,won and .85 or 1+(id%3)*.045)
        if won then task.delay(travelTime+.10,function() if board==owner then finish(true) end end) end
    end)
end

local function fences(level,cell,w,h)
    if not level.gates then return end
    for dir,d in pairs(Rules.directions) do
        local side=d[1]~=0
        for lane=1,(side and level.rows or level.cols) do
            local open=table.find(level.gates[dir],lane)
            local x=side and (d[1]<0 and 0 or w) or (lane-.5)*cell
            local y=side and (lane-.5)*cell or (d[2]<0 and 0 or h)
            if open then
                local mark=frame(board,"Exit",x-13+d[1]*10,y-13+d[2]*10,26,26,nil,4)
                for _,side in ipairs({-1,1}) do
                    local arm=frame(mark,"Arrow",side<0 and 3 or 11,10,13,4,"E6FFE2")
                    arm.Rotation=side*42
                    round(arm,2)
                end
                for _,lock in ipairs(level.locks) do
                    if dir==lock.dir and lane==lock.lane then
                        local seal=frame(board,"Lock"..lock.key,x-10,y-10,20,20,"925A2A",7)
                        round(seal,5)
                        label(seal,"Number",tostring(lock.key),0,0,20,20,15,"FFF7C1")
                    end
                end
                mark.Rotation=dir=="up" and 0 or dir=="down" and 180 or dir=="left" and -90 or 90
            else
                local ww,hh=side and 7 or cell*.88,side and cell*.88 or 7
                local rail=frame(board,"Bamboo",x-ww/2,y-hh/2,ww,hh,"FFC77D",4)
                round(rail,4);stroke(rail,"865632",2)
                bubble(board,x+(side and 0 or ww*.46),y+(side and hh*.46 or 0),9,"BD8B4E",5)
            end
        end
    end
end
function start(i)
    if working or not levels[i] then return end
    working=true
    local newToken=request("begin",i)
    working=false
    if not newToken then
        local panel=card(overlay(),240,195)
        label(panel,"Error",tr("โหลดด่านไม่สำเร็จ","Could not load this pond"),5,24,340,54,24)
        button(panel,"Retry",tr("ลองอีกครั้ง","Retry"),55,104,240,49,function() start(i) end,true)
        return
    end
    token=newToken
    paid=false
    index=i
    playMusic()
    local level=levels[i]
    local s=screen("Pond"..i)
    state=Rules.begin(level); history={}; visuals={}
    locked=true; modal=nil
    button(s,"Menu",tr("เมนู","Menu"),10,19,64,43,openMenu,false)
    local title=label(s,"Level",tr("ด่าน ","Level ")..i.." / "..#levels,75,14,250,54,36)
    outline(title,"E9FFE9",.22)
    local counter=frame(s,"Remaining",307,20,78,42,"FFEFCA",3)
    round(counter,18);stroke(counter,"8CC8A8",2)
    picture(counter,"Duck",6,5,32,32)
    remaining=label(counter,"Count","",38,2,34,38,23)
    hearts=label(s,"Hearts","",66,65,147,38,26,"F34E57")
    stars=label(s,"Stars","",204,65,125,38,24,gold)
    outline(hearts,"FEF3CF",.13);outline(stars,"95632A",.18)
    message=label(s,"Hint",tr("แตะเป็ดที่ทางข้างหน้าว่าง","Tap a duck with a clear path"),22,114,356,55,19,"0A5351")
    if #level.locks>0 then
        message.Text=tr("พาเป็ดหมายเลขออก เพื่อเปิดประตูเลขเดียวกัน","Release numbered ducks to open matching gates")
    end
    outline(message,"E2FFF3",.20)
    local cell=math.min(89,math.floor(390/(level.cols+.4)),math.floor(420/(level.rows+.8)))
    local w,h=cell*level.cols,cell*level.rows
    board=frame(s,"Nest",(400-w)/2,369-h/2,w,h,nil,4)
    local owner=board
    for y=1,level.rows do for x=1,level.cols do
        local tile=frame(board,"WaterCell",(x-1)*cell+2,(y-1)*cell+2,cell-4,cell-4,"479F9F")
        tile.BackgroundTransparency=.61
        round(tile,9);stroke(tile,"C4F8DE",1.4,.35)
    end end
    fences(level,cell,w,h)
    local restart=button(s,"Restart",tr("เริ่มใหม่","Restart"),147,634,106,48,function() if not locked and not modal then start(i) end end,false)
    restart.TextSize=19
    for id,duck in ipairs(level.ducks) do
        local x,y=(duck.x-.5)*cell,(duck.y-.5)*cell
        local outerDuck=frame(board,"Duck"..id,x,y-88,cell,cell,nil,5)
        outerDuck.AnchorPoint=Vector2.new(.5,.5)
        local size=cell*(duck.mascot and 1.02 or .86)
        local body=picture(outerDuck,duck.mascot and "Pot" or "Duck",cell/2,cell/2,size,size,3)
        body.AnchorPoint=Vector2.new(.5,.5)
        body.Rotation=Rules.directions[duck.dir][3]
        local hit=item("TextButton",outerDuck,{Name="Tap",Size=scale(1,1),BackgroundTransparency=1,Text="",ZIndex=10})
        local rec={outer=outerDuck,body=body,hit=hit,x=x,y=y,busy=false}
        local badgeText=duck.key and tostring(duck.key) or (duck.sleepy and "Z" or (duck.stubborn and "+90" or nil))
        if badgeText then
            local badge=frame(outerDuck,"Mark",0,0,duck.stubborn and 26 or 18,17,duck.key and "925A2A" or "315F71",6)
            round(badge,6)
            label(badge,"Symbol",badgeText,0,0,duck.stubborn and 26 or 18,17,12,"FFF6D9")
            rec.badge=badge
        end
        if duck.egg then
            local egg=frame(outerDuck,"Egg",cell*.23,cell*.13,cell*.54,cell*.73,"FFF1C3",4)
            round(egg,cell*.32);stroke(egg,"C99765",2)
            rec.eggShell=egg
            egg.Visible=Rules.isEgg(state,id)
            body.Visible=not egg.Visible
        end
        visuals[id]=rec
        hit.Activated:Connect(function() tapped(id) end)
        task.delay(math.min(id*.027,.64),function()
            if outerDuck.Parent then tween(outerDuck,.40,{Position=pos(x,y)},Enum.EasingStyle.Back) end
        end)
    end
    resize()
    status()
    task.delay(.42+math.min(#level.ducks*.027,.64),function()
        if board==owner then locked=false;clock=os.clock() end
    end)
end

-- The Android sheet includes a second pose that looks up at the player.
task.spawn(function()
    local cursor=0
    while gui.Parent do
        task.wait(3.3)
        if board and not locked and not modal and #visuals>0 then
            for _=1,#visuals do
                cursor=cursor%#visuals+1
                local rec=visuals[cursor]
                if state.live[cursor] and rec.body.Parent and not rec.busy then
                    local normal=state.level.ducks[cursor].mascot and "Pot" or "Duck"
                    local resting=rec.body:FindFirstChild(normal)
                    if resting then
                        local face=Art.draw(rec.body,normal.."Look")
                        resting.Visible=false
                        task.delay(.7,function()
                            if resting.Parent then resting.Visible=true end
                            face:Destroy()
                        end)
                    end
                    break
                end
            end
        end
    end
end)
task.spawn(function()
    while gui.Parent do
        task.wait(.45)
        if board and board.Parent and not locked and not modal and os.clock()-clock>7 then
            clock=os.clock()
            for id,rec in ipairs(visuals) do
                if Rules.free(state,id) and rec.body.Parent then
                    local base=rec.body.Rotation
                    local angle=8
                    -- Two pale wings appear on the sides and fold back into the sprite.
                    for _,side in ipairs({-1,1}) do
                        local wing=bubble(rec.body,0,0,15,"FFF0AD",2)
                        wing.Name="HintWing"
                        wing.Position=scale(.5+side*.31,.54);wing.Rotation=side*32
                        tween(wing,.23,{Position=scale(.5+side*.47,.48),Size=pos(19,9)})
                        Debris:AddItem(wing,.48)
                    end
                    tween(rec.body,.13,{Rotation=base+angle})
                    task.delay(.14,function() if rec.body.Parent then tween(rec.body,.17,{Rotation=base-angle}) end end)
                    task.delay(.33,function() if rec.body.Parent then tween(rec.body,.18,{Rotation=base}) end end)
                    break
                end
            end
        end
    end
end)
home()
